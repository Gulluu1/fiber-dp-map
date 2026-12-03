"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/app/providers/AuthProvider";

interface Output {
  id: string;
  output_no: number;
  colour: string;
  power_dbm: number;
}

interface OutputsManagerProps {
  dpId: string;
  initialOutputs: Output[];
  onOutputsChange: (outputs: Output[]) => void;
}

export function OutputsManager({ dpId, initialOutputs, onOutputsChange }: OutputsManagerProps) {
  const { role } = useAuth();
  const canEdit = role === "owner" || role === "engineer";

  const [outputs, setOutputs] = useState<Output[]>(initialOutputs);
  const [isLoading, setIsLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<{ colour: string; power_dbm: string }>({ colour: "", power_dbm: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    setOutputs(initialOutputs);
  }, [initialOutputs]);

  const fetchOutputs = async () => {
    try {
      const res = await fetch(`/api/dps/${dpId}/outputs`);
      const data = await res.json();
      if (data.outputs) {
        setOutputs(data.outputs);
        onOutputsChange(data.outputs);
      }
    } catch (err) {
      setError("Failed to load outputs");
    }
  };

  const handleAddOutput = async (output_no: number, colour: string, power_dbm: number) => {
    setIsLoading(true);
    setError("");

    const res = await fetch(`/api/dps/${dpId}/outputs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({ output_no, colour, power_dbm }),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsLoading(false);
      throw new Error(result.error || "Failed to add output");
    }

    await fetchOutputs();
    setIsLoading(false);
  };

  const handleUpdateOutput = async (id: string, colour: string, power_dbm: number) => {
    setIsLoading(true);
    setError("");

    const res = await fetch(`/api/outputs/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({ colour, power_dbm }),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsLoading(false);
      throw new Error(result.error || "Failed to update output");
    }

    await fetchOutputs();
    setEditingId(null);
    setIsLoading(false);
  };

  const handleDeleteOutput = async (id: string) => {
    if (!confirm("Delete this output?")) return;

    setIsLoading(true);
    setError("");

    const res = await fetch(`/api/outputs/${id}`, {
      method: "DELETE",
      headers: { "x-user-role": role || "" },
    });

    if (!res.ok) {
      const result = await res.json();
      setIsLoading(false);
      setError(result.error || "Failed to delete output");
      return;
    }

    await fetchOutputs();
    setIsLoading(false);
  };

  const startEdit = (output: Output) => {
    setEditingId(output.id);
    setEditData({ colour: output.colour, power_dbm: output.power_dbm.toString() });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditData({ colour: "", power_dbm: "" });
  };

  const handleSaveEdit = (output: Output) => {
    const power = parseFloat(editData.power_dbm);
    if (isNaN(power)) {
      setError("Invalid power value");
      return;
    }
    handleUpdateOutput(output.id, editData.colour, power);
  };

  const handleQuickAdd = (splitterType: number) => {
    const existingNos = outputs.map(o => o.output_no);
    const newOutputs: Array<{ output_no: number; colour: string; power_dbm: number }> = [];

    for (let i = 1; i <= splitterType; i++) {
      if (!existingNos.includes(i)) {
        newOutputs.push({
          output_no: i,
          colour: `Core ${i}`,
          power_dbm: -15,
        });
      }
    }

    if (newOutputs.length === 0) return;

    const addSequentially = async () => {
      for (const out of newOutputs) {
        await handleAddOutput(out.output_no, out.colour, out.power_dbm);
      }
    };
    addSequentially();
  };

  const nextOutputNo = outputs.length > 0
    ? Math.max(...outputs.map(o => o.output_no)) + 1
    : 1;

  return (
    <div className="space-y-4">
      {/* Quick Add Splitter */}
      <div className="rounded-lg bg-slate-800/50 p-4 border border-slate-700">
        <p className="text-sm font-medium text-slate-300 mb-3">Quick Add Splitter</p>
        <div className="flex flex-wrap gap-2">
          {[2, 4, 8, 16, 32].map((splitter) => (
            <button
              key={splitter}
              type="button"
              onClick={() => handleQuickAdd(splitter)}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-700 text-slate-300 hover:bg-slate-600 hover:text-white transition-colors disabled:opacity-50"
            >
              1x{splitter}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Adds outputs 1 to N with default power -15 dBm
        </p>
      </div>

      {/* Custom Add Output */}
      {canEdit && (
        <AddOutputForm
          dpId={dpId}
          nextOutputNo={nextOutputNo}
          onAdd={handleAddOutput}
          isLoading={isLoading}
        />
      )}

      {/* Outputs List */}
      <div className="space-y-3">
        {outputs.length === 0 ? (
          <div className="rounded-lg bg-slate-800/50 p-6 border border-slate-700 text-center">
            <p className="text-slate-400">No outputs configured</p>
            {canEdit && (
              <p className="text-xs text-slate-500 mt-1">Use Quick Add or Custom Add to create outputs</p>
            )}
          </div>
        ) : (
          outputs.map((output) => (
            <OutputRow
              key={output.id}
              output={output}
              isEditing={editingId === output.id}
              editData={editData}
              setEditData={setEditData}
              canEdit={canEdit}
              onEdit={startEdit}
              onSave={() => handleSaveEdit(output)}
              onCancel={cancelEdit}
              onDelete={() => handleDeleteOutput(output.id)}
              isLoading={isLoading}
            />
          ))
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

interface AddOutputFormProps {
  dpId: string;
  nextOutputNo: number;
  onAdd: (output_no: number, colour: string, power_dbm: number) => Promise<void>;
  isLoading: boolean;
}

function AddOutputForm({ dpId, nextOutputNo, onAdd, isLoading }: AddOutputFormProps) {
  const [outputNo, setOutputNo] = useState(nextOutputNo);
  const [colour, setColour] = useState("");
  const [power, setPower] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!colour.trim()) {
      setError("Colour is required");
      return;
    }

    const powerVal = parseFloat(power);
    if (isNaN(powerVal)) {
      setError("Valid power (dBm) is required");
      return;
    }

    try {
      await onAdd(outputNo, colour.trim(), powerVal);
      setOutputNo((prev) => prev + 1);
      setColour("");
      setPower("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add output");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-lg bg-slate-800/50 p-4 border border-slate-700 space-y-3">
      <p className="text-sm font-medium text-slate-300">Add Custom Output</p>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs text-slate-500 mb-1">Output #</label>
          <input
            type="number"
            min="1"
            value={outputNo}
            onChange={(e) => setOutputNo(parseInt(e.target.value) || 1)}
            className="w-full rounded bg-slate-700 border border-slate-600 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Colour</label>
          <input
            type="text"
            value={colour}
            onChange={(e) => setColour(e.target.value)}
            className="w-full rounded bg-slate-700 border border-slate-600 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g., Blue, Orange"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Power (dBm)</label>
          <input
            type="number"
            step="0.1"
            value={power}
            onChange={(e) => setPower(e.target.value)}
            className="w-full rounded bg-slate-700 border border-slate-600 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="-15.5"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
      >
        {isLoading ? "Adding..." : "Add Output"}
      </button>
      {error && <p className="text-xs text-red-400 text-center">{error}</p>}
    </form>
  );
}

interface OutputRowProps {
  output: Output;
  isEditing: boolean;
  editData: { colour: string; power_dbm: string };
  setEditData: React.Dispatch<React.SetStateAction<{ colour: string; power_dbm: string }>>;
  canEdit: boolean;
  onEdit: (output: Output) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
  isLoading: boolean;
}

function OutputRow({
  output,
  isEditing,
  editData,
  setEditData,
  canEdit,
  onEdit,
  onSave,
  onCancel,
  onDelete,
  isLoading,
}: OutputRowProps) {
  return (
    <div className="rounded-lg bg-slate-800/50 p-4 border border-slate-700">
      {isEditing ? (
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1">
            <label className="block text-xs text-slate-500 mb-1">Colour</label>
            <input
              type="text"
              value={editData.colour}
              onChange={(e) => setEditData({ ...editData, colour: e.target.value })}
              className="w-full rounded bg-slate-700 border border-slate-600 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs text-slate-500 mb-1">Power (dBm)</label>
            <input
              type="number"
              step="0.1"
              value={editData.power_dbm}
              onChange={(e) => setEditData({ ...editData, power_dbm: e.target.value })}
              className="w-full rounded bg-slate-700 border border-slate-600 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={onSave}
              disabled={isLoading}
              className="px-4 py-2 rounded bg-green-600 text-white text-sm font-medium hover:bg-green-500 disabled:opacity-50"
            >
              Save
            </button>
            <button
              onClick={onCancel}
              className="px-4 py-2 rounded bg-slate-700 text-slate-300 text-sm font-medium hover:bg-slate-600"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="flex items-center gap-3">
              <span
                className="w-8 h-8 rounded-lg border-2 border-slate-600 flex items-center justify-center font-mono text-xs font-bold text-white"
                style={{ backgroundColor: output.colour.toLowerCase() }}
              >
                {output.output_no}
              </span>
              <div>
                <p className="font-medium text-white">Output {output.output_no}</p>
                <p className="text-xs text-slate-400">{output.colour}</p>
              </div>
            </div>
            <div className="ml-4 flex items-center gap-4">
              <span className="font-mono text-lg text-slate-300">
                {output.power_dbm} dBm
              </span>
            </div>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onEdit(output)}
                className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 transition-colors"
              >
                Edit
              </button>
              <button
                onClick={onDelete}
                disabled={isLoading}
                className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-medium hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}