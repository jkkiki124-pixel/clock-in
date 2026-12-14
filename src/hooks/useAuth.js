// 인증 훅 — Supabase 이메일 로그인·로그아웃·비밀번호 변경
// ★ 예전에는 비밀번호를 이 브라우저(localStorage)에만 저장해서 화면만 잠기고,
//   Supabase 데이터는 공개 키만 있으면 누구나 꺼내 볼 수 있었다.
//   이제는 Supabase 로그인을 해야만 데이터를 읽고 쓸 수 있다. (작품 갤러리 관리자와 같은 계정)
import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase.js";

export function useAuth() {
  const [session, setSession] = useState(undefined); // undefined = 아직 확인 중
  const [changePwOpen, setChangePwOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function login(email, pw) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (!error) {
      try { localStorage.setItem("artschool_admin_email", email.trim()); } catch {}
    }
    return !error;
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  // 현재 비밀번호를 한 번 더 확인한 뒤 새 비밀번호로 바꾼다
  async function changePw(oldPw, newPw) {
    const email = session?.user?.email;
    if (!email) return false;
    const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: oldPw });
    if (checkError) return false;
    const { error } = await supabase.auth.updateUser({ password: newPw });
    return !error;
  }

  return {
    loading: session === undefined,
    authed: !!session,
    isFirstRun: false,
    changePwOpen, setChangePwOpen,
    login, logout, changePw,
  };
}
