import { NextRequest, NextResponse } from "next/server";
import { logActivity } from "@/lib/activity-server";
import { getSupabaseAdmin } from "@/lib/customer-server";
import {
  PHOTO_BUCKET,
  PHOTO_SQL_MESSAGE,
  isPhotoSetupMissing,
  photoTable,
  type PhotoKind,
} from "@/lib/photo-server";

// DP/Tower photo: dalna/badlana Owner + Engineer, hatana sirf Owner.
// Photo private bucket mein hai; dekhne ka link signed URL se milta hai.

function parseKind(value: unknown): PhotoKind | null {
  return value === "dp" || value === "tower" ? value : null;
}

async function signedUrl(supabase: ReturnType<typeof getSupabaseAdmin>, path: string) {
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function GET(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json({ error: "Forbidden: Login karke hi photo dikhegi" }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const kind = parseKind(params.get("kind"));
  const id = params.get("id");
  if (!kind || !id) {
    return NextResponse.json({ error: "kind aur id chahiye" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(photoTable(kind))
    .select("photo_path")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    if (isPhotoSetupMissing(error)) {
      return NextResponse.json({ photoUrl: null, setupMissing: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data?.photo_path) {
    await logActivity(supabase, role, "hataya", "Photo", kind === "dp" ? "DP photo" : "Tower photo");
  return NextResponse.json({ photoUrl: null, setupMissing: false });
  }
  try {
    const photoUrl = await signedUrl(supabase, data.photo_path);
    await logActivity(supabase, role, "joda", "Photo", kind === "dp" ? "DP photo" : "Tower photo");
    return NextResponse.json({ photoUrl, setupMissing: false });
  } catch (err) {
    if (isPhotoSetupMissing(err as { message?: string })) {
      return NextResponse.json({ photoUrl: null, setupMissing: true });
    }
    return NextResponse.json({ error: "Photo ka link nahi ban paya" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json({ error: "Forbidden: Login karke hi photo dalegi" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const kind = parseKind(body.kind);
    const id = typeof body.id === "string" ? body.id : "";
    const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
    if (!kind || !id) {
      return NextResponse.json({ error: "kind aur id chahiye" }, { status: 400 });
    }
    // Browser photo chhoti karke JPEG bhejta hai; yahan bhi jaanch pakki.
    const base64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length < 100 || bytes.length > 3 * 1024 * 1024) {
      return NextResponse.json({ error: "Photo sahi nahi hai ya bahut badi hai." }, { status: 400 });
    }
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    if (!isJpeg && !isPng) {
      return NextResponse.json({ error: "Sirf photo (JPG/PNG) dalo." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Purani photo ka path pehle lo, taaki badalne par purani file hat jaye.
    const { data: existing, error: readError } = await supabase
      .from(photoTable(kind))
      .select("photo_path")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      if (isPhotoSetupMissing(readError)) {
        return NextResponse.json({ error: PHOTO_SQL_MESSAGE, code: "PHOTO_SQL_MISSING" }, { status: 503 });
      }
      return NextResponse.json({ error: readError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: kind === "dp" ? "DP map par nahi hai." : "Tower map par nahi hai." }, { status: 404 });
    }

    const path = `${kind}/${id}-${Date.now()}.${isPng ? "png" : "jpg"}`;
    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, bytes, { contentType: isPng ? "image/png" : "image/jpeg", upsert: false });
    if (uploadError) {
      if (isPhotoSetupMissing(uploadError)) {
        return NextResponse.json({ error: PHOTO_SQL_MESSAGE, code: "PHOTO_SQL_MISSING" }, { status: 503 });
      }
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { error: updateError } = await supabase
      .from(photoTable(kind))
      .update({ photo_path: path })
      .eq("id", id);
    if (updateError) {
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
      if (isPhotoSetupMissing(updateError)) {
        return NextResponse.json({ error: PHOTO_SQL_MESSAGE, code: "PHOTO_SQL_MISSING" }, { status: 503 });
      }
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    if (existing.photo_path) {
      await supabase.storage.from(PHOTO_BUCKET).remove([existing.photo_path]);
    }

    const photoUrl = await signedUrl(supabase, path).catch(() => null);
    return NextResponse.json({ photoUrl, setupMissing: false });
  } catch {
    return NextResponse.json({ error: "Photo nahi dal payi, dobara koshish karo." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner") {
    return NextResponse.json({ error: "Forbidden: Photo sirf Owner hata sakta hai" }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const kind = parseKind(params.get("kind"));
  const id = params.get("id");
  if (!kind || !id) {
    return NextResponse.json({ error: "kind aur id chahiye" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: existing, error: readError } = await supabase
    .from(photoTable(kind))
    .select("photo_path")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    if (isPhotoSetupMissing(readError)) {
      return NextResponse.json({ error: PHOTO_SQL_MESSAGE, code: "PHOTO_SQL_MISSING" }, { status: 503 });
    }
    return NextResponse.json({ error: readError.message }, { status: 500 });
  }

  const { error: updateError } = await supabase
    .from(photoTable(kind))
    .update({ photo_path: null })
    .eq("id", id);
  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }
  if (existing?.photo_path) {
    await supabase.storage.from(PHOTO_BUCKET).remove([existing.photo_path]);
  }
  return NextResponse.json({ photoUrl: null, setupMissing: false });
}
