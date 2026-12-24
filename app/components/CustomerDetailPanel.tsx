"use client";

import {
  customerExpiryStatus,
  customerStatusColors,
  formatCustomerExpiry,
  type Customer,
} from "@/lib/customer";

interface CustomerDetailPanelProps {
  customer: Customer;
  dpNumber: string | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
  isOwner: boolean;
  onMeasure?: () => void;
  onDrawRoute?: () => void;
  onEditRoute?: () => void;
  onExtendRoute?: () => void;
  onDeleteRoute?: () => void;
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
      <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="mt-0.5 break-words text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

export function CustomerDetailPanel({ customer, dpNumber, onClose, onEdit, onDelete, isDeleting, isOwner, onMeasure, onDrawRoute, onEditRoute, onExtendRoute, onDeleteRoute }: CustomerDetailPanelProps) {
  const status = customerExpiryStatus(customer.expiry_date);
  const statusColor = customerStatusColors[status];

  return (
    <div className="flex min-h-0 flex-1 flex-col min-w-0 animate-slide-in-right">
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2"
            style={{ backgroundColor: statusColor.bg, borderColor: statusColor.border }}
            aria-hidden="true"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
              <path d="M9.5 21v-6h5v6" />
            </svg>
          </span>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-white truncate">{customer.name}</h3>
            <p className="text-xs text-slate-400">
              Customer · {customer.franchise}
              {customer.user_id ? ` · ${customer.user_id}` : ""}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          aria-label="Close"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div
          className="rounded-xl border p-3 text-sm font-semibold text-white"
          style={{ backgroundColor: `${statusColor.bg}33`, borderColor: statusColor.border }}
        >
          {formatCustomerExpiry(customer.expiry_date)}
          <span className="block text-xs font-medium text-slate-300">{statusColor.label}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <InfoBox label="User ID" value={customer.user_id || "—"} />
          <InfoBox label="Mobile" value={customer.mobile || "—"} />
          <InfoBox label="Franchise" value={customer.franchise} />
          <InfoBox label="Plan speed" value={customer.plan_speed || "—"} />
          <InfoBox label="DP" value={dpNumber || "DP nahi judi"} />
          <InfoBox label="DP Output" value={customer.output_no != null ? `Output ${customer.output_no}` : "—"} />
          <InfoBox label="Power" value={customer.power_dbm != null ? `${customer.power_dbm} dBm` : "—"} />
          <InfoBox label="Expiry" value={customer.expiry_date || "—"} />
          <InfoBox
            label="Cable line"
            value={
              customer.route_length_meters != null
                ? `${customer.route_length_meters} m (draw ki hui)`
                : dpNumber
                  ? "Seedhi line (draw nahi ki)"
                  : "DP nahi judi"
            }
          />
        </div>

        {customer.note && (
          <div className="border-t border-slate-800 pt-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Note</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">{customer.note}</p>
          </div>
        )}

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Jagah: {customer.latitude.toFixed(6)}, {customer.longitude.toFixed(6)}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 p-4 border-t border-slate-800 bg-white/95 dark:bg-slate-900/50 flex-shrink-0">
        {isOwner && (
          <>
            <button
              onClick={onMeasure}
              className="min-h-12 w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
            >
              Measure from here
            </button>
            {customer.route_length_meters == null ? (
              <button
                onClick={onDrawRoute}
                className="min-h-12 w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-500"
              >
                DP se ghar tak cable line banao
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={onEditRoute}
                  className="min-h-12 flex-1 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-500"
                >
                  Line Edit
                </button>
                <button
                  onClick={onExtendRoute}
                  className="min-h-12 flex-1 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-500"
                >
                  Line Extend
                </button>
                <button
                  onClick={onDeleteRoute}
                  className="min-h-12 flex-1 rounded-lg bg-red-600/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500"
                >
                  Line Delete
                </button>
              </div>
            )}
          </>
        )}
        <div className="flex gap-3">
          <button
            onClick={onEdit}
            className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            Edit karo
          </button>
          {isOwner && (
            <button
              onClick={onDelete}
              disabled={isDeleting}
              className="min-h-12 flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {isDeleting ? "Delete ho raha hai..." : "Delete karo"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
