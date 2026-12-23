"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers/AuthProvider";
import { CableForm } from "@/app/components/CableForm";
import { CableCard } from "@/app/components/CableCard";

interface Cable {
  id: string;
  franchise: "GTPL" | "RADINET";
  name: string;
  core_count: number;
  created_at: string;
  cores: Array<{
    id: string;
    core_no: number;
    colour: string;
    is_main_line: boolean;
  }>;
}

export default function CablesPage() {
  const { role, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !role) {
      router.push("/login");
    }
  }, [authLoading, role, router]);

  const [cables, setCables] = useState<Cable[]>([]);
  const [coreSizeOptions, setCoreSizeOptions] = useState<number[]>([
    1, 2, 4, 6, 12, 24, 48, 96, 120, 144, 200, 288,
  ]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCable, setEditingCable] = useState<Cable | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");

  const isOwner = role === "owner";

  const fetchCables = async () => {
    try {
      const res = await fetch("/api/cables");
      const data = await res.json();
      if (data.cables) {
        setCables(data.cables);
        if (data.coreSizeOptions) {
          setCoreSizeOptions(data.coreSizeOptions);
        }
      }
    } catch (err) {
      setError("Failed to load cables");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      fetchCables();
    }
  }, [authLoading]);

  const handleAddCable = async (data: {
    franchise: "GTPL" | "RADINET";
    name: string;
    core_count: number;
  }) => {
    setIsSubmitting(true);
    setError("");

    const res = await fetch("/api/cables", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      throw new Error(result.error || "Failed to add cable");
    }

    setCables((prev) => [result.cable, ...prev]);
    setShowForm(false);
    setIsSubmitting(false);
  };

  const handleEditCable = async (data: {
    franchise: "GTPL" | "RADINET";
    name: string;
    core_count: number;
  }) => {
    if (!editingCable) return;

    setIsSubmitting(true);
    setError("");

    const res = await fetch(`/api/cables/${editingCable.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      throw new Error(result.error || "Failed to update cable");
    }

    setCables((prev) =>
      prev.map((c) => (c.id === editingCable.id ? result.cable : c))
    );
    setEditingCable(null);
    setIsSubmitting(false);
  };

  const handleDeleteCable = async (id: string) => {
    if (!confirm("Are you sure you want to delete this cable? This will also delete all its cores and associated DPs.")) {
      return;
    }

    setIsDeleting(id);
    setError("");

    const res = await fetch(`/api/cables/${id}`, {
      method: "DELETE",
      headers: { "x-user-role": role || "" },
    });

    const result = await res.json();
    if (!res.ok) {
      setIsDeleting(null);
      setError(result.error || "Failed to delete cable");
      return;
    }

    setCables((prev) => prev.filter((c) => c.id !== id));
    setIsDeleting(null);
  };

  const startEdit = (cable: Cable) => {
    setEditingCable(cable);
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingCable(null);
    setError("");
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Cables</h1>
          <p className="mt-1 text-slate-400">Manage fiber cables and core assignments</p>
        </div>
        {isOwner && (
          <button
            onClick={() => { setEditingCable(null); setShowForm(true); }}
            className="rounded-lg bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Add Cable
          </button>
        )}
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400" role="alert">
          {error}
        </div>
      )}

      {showForm && (
        <div className="mb-8">
          <CableForm
            initialData={editingCable}
            onSubmit={editingCable ? handleEditCable : handleAddCable}
            onCancel={cancelForm}
            isLoading={isSubmitting}
            coreSizeOptions={coreSizeOptions}
          />
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 animate-pulse">
              <div className="h-6 bg-slate-700 rounded w-3/4 mb-4"></div>
              <div className="h-4 bg-slate-700 rounded w-1/2 mb-4"></div>
              <div className="h-4 bg-slate-700 rounded w-1/3"></div>
            </div>
          ))}
        </div>
      ) : cables.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center">
          <div className="text-6xl mb-4">🔗</div>
          <h3 className="text-xl font-semibold text-white mb-2">No cables yet</h3>
          <p className="text-slate-400 mb-6">Create your first fiber cable to get started</p>
          {isOwner && (
            <button
              onClick={() => setShowForm(true)}
              className="rounded-lg bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-500"
            >
              Add Cable
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cables.map((cable) => (
            <CableCard
              key={cable.id}
              cable={cable}
              onEdit={startEdit}
              onDelete={handleDeleteCable}
              isDeleting={isDeleting === cable.id}
              coreSizeOptions={coreSizeOptions}
            />
          ))}
        </div>
      )}
    </div>
  );
}