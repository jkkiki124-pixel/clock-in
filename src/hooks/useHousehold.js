// 개인 가계부 데이터 훅 — Supabase 연동 (주유·식대·쇼핑 등 개인 지출 CRUD, 사업 장부와 분리)
import { useState, useEffect, useCallback } from "react";
import { supabase } from "../lib/supabase.js";

export function useHousehold() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("household_entries")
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
        category: row.category,
        amount: row.amount,
        memo: row.memo,
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  async function addEntry({ date, category, amount, memo }) {
    const { error } = await supabase.from("household_entries").insert({
      date, category, amount: Number(amount) || 0, memo: memo || null,
    });
    if (error) console.error("가계부 입력 실패:", error);
    await loadEntries();
  }

  async function updateEntry(id, { date, category, amount, memo }) {
    const { error } = await supabase
      .from("household_entries")
      .update({ date, category, amount: Number(amount) || 0, memo: memo || null })
      .eq("id", id);
    if (error) console.error("가계부 수정 실패:", error);
    await loadEntries();
  }

  async function deleteEntry(id) {
    const { error } = await supabase.from("household_entries").delete().eq("id", id);
    if (error) console.error("가계부 삭제 실패:", error);
    await loadEntries();
  }

  return { entries, loading, addEntry, updateEntry, deleteEntry };
}
