import type { NextRequest } from "next/server";
import { validOverrideReason, type FinalStatus } from "@/lib/rules";
import { authorized, body, forbidden, invalid, itemId, json, missing, transaction } from "../_shared";

const labels: readonly FinalStatus[] = ["OK", "WARN", "ALERT", "INVALID", "ERROR"];

export async function POST(req: NextRequest) {
  const user = authorized(req, "override");
  if (!user) return forbidden();
  const input = await body(req);
  const id = itemId(input.item_id ?? input.id);
  const status = input.status ?? input.new_status;
  const reason = input.reason;
  if (!id || !labels.some(label => label === status)) return invalid();
  if (!validOverrideReason(reason) || reason.includes("\0")) {
    return json({ error: "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร" }, 400);
  }
  return transaction(async db => {
    const { rows: [item] } = await db.query("SELECT status FROM items WHERE id = $1 FOR UPDATE", [id]);
    if (!item) return missing();
    if (!labels.includes(item.status)) return json({ error: "รายการยังประมวลผลไม่เสร็จ" }, 409);
    await db.query(
      `INSERT INTO overrides (item_id, user_id, old_status, new_status, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, user.id, item.status, status, reason.trim()],
    );
    const { rows: [updated] } = await db.query(
      `UPDATE items SET original_status = COALESCE(original_status, status), status = $2
       WHERE id = $1 RETURNING id, status, original_status`, [id, status],
    );
    return json({ item: updated });
  });
}
