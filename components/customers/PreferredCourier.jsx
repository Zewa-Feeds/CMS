"use client";

import { useState } from "react";
import { Truck, Pencil } from "lucide-react";
import { COURIER_OPTIONS } from "@/lib/constants";
import { customers as customersApi } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";

const OTHER = "__other__";

/**
 * Shows a customer's preferred courier and lets Ops/Admin change it in place.
 *
 * Used on the customer profile and on the order page, because the first order
 * is when ops ask, and they're on the order page when they do.
 *
 * `onSaved(value)` gets the stored value (string or null).
 */
export function PreferredCourier({ customerId, value, canEdit, onSaved, compact = false }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [saving, setSaving] = useState(false);

  const start = () => {
    const known = COURIER_OPTIONS.includes(value);
    setChoice(!value ? "" : known ? value : OTHER);
    setOther(value && !known ? value : "");
    setEditing(true);
  };

  const save = async () => {
    const next = choice === OTHER ? other.trim() : choice;
    if (choice === OTHER && !next) {
      toast.push("Type the courier name.", { bad: true });
      return;
    }
    setSaving(true);
    try {
      const res = await customersApi.setPreferredCourier(customerId, next || null);
      toast.push(next ? `Preferred courier set to ${next}.` : "Preferred courier cleared.");
      setEditing(false);
      onSaved?.(res?.preferredCourier ?? (next || null));
    } catch (err) {
      toast.push(err?.message || "Could not save the courier.", { bad: true });
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <div className="space-y-2">
        <Select value={choice} onChange={(e) => setChoice(e.target.value)} disabled={saving}>
          <option value="">No preference</option>
          {COURIER_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value={OTHER}>Other (type it in)</option>
        </Select>
        {choice === OTHER && (
          <Input
            autoFocus
            value={other}
            maxLength={60}
            placeholder="Courier name"
            onChange={(e) => setOther(e.target.value)}
            disabled={saving}
          />
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="primary" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <span className={`flex items-center gap-2 ${compact ? "" : "justify-end"}`}>
      {value ? (
        <span className="flex items-center gap-1.5 font-medium">
          <Truck size={14} className="text-muted-2" />
          {value}
        </span>
      ) : (
        <span className="text-muted">Not set</span>
      )}
      {canEdit && (
        <button
          type="button"
          onClick={start}
          className="flex items-center gap-1 text-[12px] underline decoration-dotted"
        >
          <Pencil size={11} /> {value ? "Change" : "Set"}
        </button>
      )}
    </span>
  );
}
