// The first screen for someone who isn't signed in: Google, or a code sent by email.
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { reason } from "../books.ts";
import { codeAddress, codeProblem, digits, keepSent, sentLately, type Sent } from "../signin.ts";
import googleG from "../google-g.png";
import { Button, Field, Input, Panel } from "./ui.tsx";

const AGAIN = 60; // Supabase sends one address a code a minute at most

// "address" is filled in already, for someone who has to use that one.
export function SignIn({ text, address = "", onDone }: { text: string; address?: string; onDone: () => void }) {
  const [sent, setSent] = useState<Sent | null>(sentLately), [email, setEmail] = useState(address), [code, setCode] = useState("");
  const [asking, setAsking] = useState(!!address), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const wait = useWait(sent);
  const run = async (what: () => Promise<unknown>, problem: (e: unknown) => string) => {
    setBusy(true);
    setNote("");
    try {
      await what();
      return true;
    } catch (e) {
      setNote(problem(e));
      return false;
    } finally { setBusy(false); }
  };
  const remember = (to: Sent | null) => { keepSent(to); setSent(to); setCode(""); };
  const send = async (to: string) => { if (await run(() => api.sendCode(to), codeProblem)) remember({ email: to, at: Date.now() }); };
  const ask = () => {
    const typed = codeAddress(email);
    if ("wrong" in typed) setNote(typed.wrong); else void send(typed.email);
  };
  const check = async () => {
    if (!await run(() => api.useCode(sent!.email, code), codeProblem)) return;
    keepSent(null);
    onDone();
  };
  const problem = <p role="alert" className="mt-2.5 text-[15px]/[1.4] text-warn empty:hidden">{note}</p>;
  if (sent) {
    return (
      <Panel className="max-w-[460px]!">
        <h2 className="text-center">Check your email</h2>
        <p className="mt-1 text-center wrap-anywhere">We sent a code to <b>{sent.email}</b>. If it isn’t there in a minute, look in your spam folder.</p>
        <form className="mt-4" onSubmit={e => { e.preventDefault(); void check(); }}>
          <Field label="Code from the email">
            <Input type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} className="text-center text-[22px]! tracking-[.2em]"
              onChange={e => { setCode(digits(e.target.value)); setNote(""); }} />
          </Field>
          {problem}
          <Button look="go" type="submit" className="mt-3 w-full" disabled={busy || code.length < 6}>Sign in</Button>
        </form>
        <p className="mt-2 flex flex-wrap justify-between gap-x-5">
          <Button look="link" className="text-[15px]!" disabled={busy || wait > 0} onClick={() => send(sent.email)}>{wait > 0 ? `New code in ${wait} s` : "Send a new code"}</Button>
          <Button look="link" className="text-[15px]!" disabled={busy} onClick={() => { remember(null); setNote(""); setAsking(true); }}>Use another way</Button>
        </p>
      </Panel>
    );
  }
  return (
    <Panel className="max-w-[460px]!">
      <h2 className="text-center">Find any book you own</h2>
      <p className="text-center wrap-anywhere">{text}</p>
      <GoogleButton disabled={busy} onClick={() => run(api.signIn, e => `Couldn’t start sign-in (${reason(e)}).`)} />
      {asking
        ? (
          <form className="mt-5 border-t border-line pt-4" onSubmit={e => { e.preventDefault(); ask(); }}>
            <Field label="Your email address">
              <Input type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus placeholder="name@example.com" value={email}
                onChange={e => { setEmail(e.target.value); setNote(""); }} />
            </Field>
            {problem}
            <Button type="submit" className="mt-3 w-full" disabled={busy || !email.trim()}>Email me a code</Button>
          </form>
        )
        : <>{problem}<Button className="mt-2.5 w-full" disabled={busy} onClick={() => { setNote(""); setAsking(true); }}>Email me a code</Button></>}
    </Panel>
  );
}

// Google's own button, light or dark with the app. Its colors, lettering, "G" and proportions are set by Google
// (https://developers.google.com/identity/branding-guidelines), drawn here at 1.15 times so it is as tall as our buttons.
function GoogleButton(props: { disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" {...props} className="mt-4 flex h-[46px] w-full items-center justify-center gap-[11.5px] rounded-[4.6px] border border-[light-dark(#747775,#8e918f)] bg-[light-dark(#fff,#131314)] px-[14px] font-[Google_Sans,arial,sans-serif] text-[16px]/[23px] font-medium text-[light-dark(#1f1f1f,#e3e3e3)] disabled:opacity-45">
      <img src={googleG} alt="" className="size-[23px]" />
      Sign in with Google
    </button>
  );
}

// Seconds until another code can be sent.
function useWait(sent: Sent | null) {
  const left = () => sent ? Math.max(0, Math.ceil(AGAIN - (Date.now() - sent.at) / 1000)) : 0;
  const [, tick] = useState(0), wait = left();
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => tick(n => n + 1), 1000);
    return () => clearTimeout(timer);
  });
  return wait;
}
