import { useEffect, useState } from "react";
import { api } from "./api";
import { rememberSignInStart } from "./auth-return";
import type { Lang } from "../shared/types";
export function Account({
  lang,
  status,
  onChange,
  partner = false,
}: {
  lang: Lang;
  status: any;
  onChange: () => Promise<void>;
  partner?: boolean;
}) {
  const ko = lang === "ko";
  const linkMode = status?.authEmailMode === "link";
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [useCode, setUseCode] = useState(false),
    [resendAt, setResendAt] = useState(0),
    [seconds, setSeconds] = useState(0),
    [busy, setBusy] = useState(false),
    [emailOpen, setEmailOpen] = useState(false),
    [error, setError] = useState(() =>
      new URLSearchParams(location.search).has("signin_error")
        ? ko ? "Google 로그인을 마치지 못했습니다. 다시 시도해주세요." : "Google sign-in did not complete. Please try again."
        : "");
  useEffect(() => {
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const send = async () => {
    await api("auth/request", { email });
    setSent(true);
    setResendAt(Date.now() + 60000);
  };
  const verifying = sent && (!linkMode || useCode);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      const key = (e as Error).message;
      setError(
        key === "ACCOUNT_REWARD_CONFLICT"
          ? ko
            ? "현재 기록과 계정에 동일한 캠페인 보상 신청이 있습니다. 운영자 확인이 필요합니다."
            : "Your guest and account rewards conflict. Contact support before merging."
          : key === "AUTH_PROVIDER_UNAVAILABLE"
            ? ko
              ? "로그인 서버에 잠시 연결할 수 없습니다. 잠시 후 다시 시도해주세요."
              : "The sign-in service is temporarily unavailable. Please try again shortly."
            : key === "RATE_LIMIT"
              ? ko
                ? "요청이 많습니다. 잠시 기다린 뒤 다시 시도해주세요."
                : "Too many attempts. Please wait before trying again."
              : ko
                ? "인증을 완료하지 못했습니다. 연결 상태와 인증번호를 확인해주세요."
                : "Authentication failed. Check your connection and code.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="account-panel">
      {!status?.session.authenticated && <p className="signin-kicker">{ko ? "나우로 로그인" : "NOWRO SIGN IN"}</p>}
      <h3>{status?.session.authenticated ? (ko ? '로그인한 계정' : 'Signed-in account') : partner ? (ko ? '먼저 계정을 확인해주세요' : 'First, sign in to your account') : (ko ? '여행을 이어서 시작하세요' : 'Keep your travel plans together')}</h3>
      {status?.session.authenticated ? (
        <>
          <p>{status.session.email}</p>
          <p className="muted">
            {ko
              ? "로그인한 계정에서 보관한 여행코스를 확인할 수 있습니다."
              : "Access your saved travel routes with this account."}
          </p>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("auth/logout", {});
                await onChange();
              })
            }
          >
            {ko ? "로그아웃" : "Sign out"}
          </button>
        </>
      ) : !status?.authConfigured ? (
        <p className="notice">
          {ko
            ? "로그인 서버 연결 준비 중입니다. 지금은 가입 없이 이용할 수 있으며, 비회원 기록은 7일간 보관됩니다."
            : "Sign-in connection is being prepared. Continue without an account; guest records are kept for 7 days."}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (verifying) {
                await api("auth/verify", { email, code });
                setCode("");
                await onChange();
              } else {
                await send();
              }
            });
          }}
        >
          <p className="muted">
            {ko
              ? partner ? "여행객과 같은 계정을 사용합니다. 로그인 후 아래에서 업체·전문가 등록을 신청하세요." : "Google 또는 이메일로 간편하게 시작하세요. 한국 전화번호는 필요하지 않습니다."
              : partner ? "Use the same NOWRO account. After signing in, apply for partner access below." : "Continue with Google or email. No Korean phone number needed."}
          </p>
          <button
            type="button"
            className="secondary signin-google"
            disabled={busy || !status?.googleAuthUrl}
            onClick={() => {
              // The sign-in host comes from the server's SUPABASE_URL setting.
              if (!status?.googleAuthUrl) return;
              rememberSignInStart(partner, lang);
              window.location.href =
                status.googleAuthUrl +
                "&redirect_to=" +
                encodeURIComponent(window.location.origin + "/");
            }}
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.1 5.5c4.2-3.9 7.2-9.6 7.2-17z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.3-8.8 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
            {ko ? "Google로 계속하기" : "Continue with Google"}
          </button>
          {!emailOpen && !sent ? (
            <button type="button" className="secondary signin-email" onClick={() => setEmailOpen(true)}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="m4 7.5 8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              {ko ? "이메일로 계속하기" : "Continue with email"}
            </button>
          ) : (<>
          <p className="account-divider">{ko ? "이메일로 계속하기" : "Continue with email"}</p>
          <label>
            {ko ? "이메일" : "Email"}
            <input
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              disabled={busy || sent}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {!sent && <p className="account-help">{ko ? '처음 방문해도 같은 방법으로 시작할 수 있어요. 비밀번호 없이 메일로 본인을 확인합니다.' : 'New here? Start the same way. Verify by email without a password.'}</p>}
          {sent && (
            <p className="notice">
              {linkMode
                ? ko
                  ? "로그인 메일을 요청했습니다. 받은 메일의 버튼을 누르고 나우로에서 본인 계정을 확인해주세요. 메일이 없으면 스팸함을 확인해주세요."
                  : "Sign-in email requested. Click its button, then confirm your account in NOWRO. Check your spam folder if it does not arrive."
                : ko
                  ? "메일의 인증번호를 아래에 입력해주세요."
                  : "Enter the code from your email below."}
            </p>
          )}
          {verifying && (
            <label>
              {ko ? "이메일로 받은 인증번호" : "Code from your email"}
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                required
                minLength={6}
                maxLength={10}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
          )}
          <button
            type="submit"
            className="primary"
            disabled={busy || (!verifying && seconds > 0)}
          >
            {busy
              ? ko
                ? "처리 중…"
                : "Working…"
              : verifying
                ? ko
                  ? "확인하고 로그인"
                  : "Verify & sign in"
                : sent && seconds > 0
                  ? `${ko ? "다시 받기" : "Resend"} (${seconds}s)`
                  : sent
                    ? ko
                      ? "로그인 메일 다시 받기"
                      : "Resend sign-in email"
                    : linkMode
                      ? ko
                        ? "로그인 메일 받기"
                        : "Send sign-in email"
                      : ko
                        ? "인증번호 받기"
                        : "Send sign-in code"}
          </button>
          {!sent && seconds > 0 && (
            <p className="muted" role="status">
              {ko
                ? `${seconds}초 후 다시 요청할 수 있습니다.`
                : `You can request another email in ${seconds} seconds.`}
            </p>
          )}
          {sent && (
            <>
              {linkMode && (
                <button
                  className="text-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setUseCode(!useCode);
                    setCode("");
                    setError("");
                  }}
                >
                  {useCode
                    ? ko
                      ? "메일 버튼으로 로그인"
                      : "Use email link"
                    : ko
                      ? "메일에 인증번호가 있나요?"
                      : "Does your email include a code?"}
                </button>
              )}
              <button
                className="text-btn"
                type="button"
                disabled={busy}
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setUseCode(false);
                  setError("");
                }}
              >
                {ko ? "이메일 변경" : "Change email"}
              </button>
            </>
          )}
          </>)}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
