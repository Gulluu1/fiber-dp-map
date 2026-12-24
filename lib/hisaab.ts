// DP output aur cable core ka hisaab — ek jagah, taaki panel, list aur
// dashboard teeno mein ek jaisa dikhe.

export interface OutputHisaab {
  total: number;
  bhare: number;
  khaali: number;
  khaaliNumbers: number[];
  bhareNumbers: number[];
}

// DP ke kul output dp_outputs wali list se aate hain. Bhara output wo hai
// jis par koi customer juda hai (customers.dp_id + output_no).
// excludeCustomerId: customer edit karte samay uska apna output bhara na gine.
export function dpOutputHisaab(
  dp: { id: string; outputs?: Array<{ output_no: number }> | null },
  customers: Array<{ id: string; dp_id: string | null; output_no: number | null }>,
  excludeCustomerId?: string | null
): OutputHisaab {
  const outputNumbers = Array.from(
    new Set((dp.outputs || []).map((o) => o.output_no).filter((n) => Number.isFinite(n) && n > 0))
  ).sort((a, b) => a - b);

  const bhareSet = new Set<number>();
  for (const customer of customers) {
    if (customer.dp_id !== dp.id) continue;
    if (excludeCustomerId && customer.id === excludeCustomerId) continue;
    if (customer.output_no != null && customer.output_no > 0) bhareSet.add(customer.output_no);
  }

  // Customer kisi aise output par juda ho jo list mein nahi, to use bhi gino.
  const saareNumbers = Array.from(new Set([...outputNumbers, ...bhareSet])).sort((a, b) => a - b);
  const bhareNumbers = saareNumbers.filter((n) => bhareSet.has(n));
  const khaaliNumbers = saareNumbers.filter((n) => !bhareSet.has(n));

  return {
    total: saareNumbers.length,
    bhare: bhareNumbers.length,
    khaali: khaaliNumbers.length,
    khaaliNumbers,
    bhareNumbers,
  };
}

export interface CoreHisaab {
  cableId: string;
  cableName: string;
  franchise: string;
  totalCores: number;
  istemal: Array<{ coreNo: number; dpNumber: string }>;
  khaaliCores: number[];
}

// Kaun si core kis DP ko gayi (dps.cable_id + input_core_no), kaun si khaali.
export function cableCoreHisaab(
  cable: { id: string; name: string; franchise: string; core_count: number },
  dps: Array<{ dp_number: string; cable_id: string; input_core_no: number }>
): CoreHisaab {
  const istemalMap = new Map<number, string[]>();
  for (const dp of dps) {
    if (dp.cable_id !== cable.id) continue;
    if (!Number.isFinite(dp.input_core_no) || dp.input_core_no <= 0) continue;
    const list = istemalMap.get(dp.input_core_no) || [];
    list.push(dp.dp_number);
    istemalMap.set(dp.input_core_no, list);
  }

  const istemal = Array.from(istemalMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([coreNo, dpNumbers]) => ({ coreNo, dpNumber: dpNumbers.join(", ") }));

  const khaaliCores: number[] = [];
  for (let coreNo = 1; coreNo <= cable.core_count; coreNo += 1) {
    if (!istemalMap.has(coreNo)) khaaliCores.push(coreNo);
  }

  return {
    cableId: cable.id,
    cableName: cable.name,
    franchise: cable.franchise,
    totalCores: cable.core_count,
    istemal,
    khaaliCores,
  };
}

// Lambi number list chhoti karke dikhao: "1, 2, 3, 4, 5 aur 7 aur"
export function shortNumberList(numbers: number[], max = 12): string {
  if (numbers.length === 0) return "koi nahi";
  if (numbers.length <= max) return numbers.join(", ");
  return `${numbers.slice(0, max).join(", ")} aur ${numbers.length - max} aur`;
}
