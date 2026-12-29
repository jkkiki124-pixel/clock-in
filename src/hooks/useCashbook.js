// 가계부 데이터 훅 — Supabase 연동 (재료비 등 수기 입력 지출/수입 CRUD)
import { useState, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase.js";

export function useCashbook() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("cashbook_entries")
      .select("*")
      .order("date", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      console.error("가계부 조회 실패:", error);
      setLoading(false);
      return;
    }

    setEntries(
      (data || []).map((row) => ({
        id: row.id,
        date: row.date,
        item: row.item,
        type: row.type,
        amount: row.amount,
        method: row.method,
        note: row.note,
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  // 수기 입력 추가 (품목, 구분(수입/지출), 금액, 방법, 비고)
  async function addEntry({ date, item, type, amount, method, note }) {
    const { error } = await supabase.from("cashbook_entries").insert({
      date, item, type, amount: Number(amount) || 0, method: method || null, note: note || null,
    });
    if (error) console.error("가계부 입력 실패:", error);
    await loadEntries();
  }

  // 수기 입력 수정
  async function updateEntry(id, { date, item, type, amount, method, note }) {
    const { error } = await supabase
      .from("cashbook_entries")
      .update({ date, item, type, amount: Number(amount) || 0, method: method || null, note: note || null })
      .eq("id", id);
    if (error) console.error("가계부 수정 실패:", error);
    await loadEntries();
  }

  // 수기 입력 삭제
  async function deleteEntry(id) {
    const { error } = await supabase.from("cashbook_entries").delete().eq("id", id);
    if (error) console.error("가계부 삭제 실패:", error);
    await loadEntries();
  }

  return { entries, loading, addEntry, updateEntry, deleteEntry };
}
