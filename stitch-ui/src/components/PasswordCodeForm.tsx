import { useEffect, useState, type FormEvent } from "react";

import Button from "./Button";
import Input from "./Input";
import {
  getSignedInEmail,
  resetPasswordWithCode,
  sendPasswordResetCode,
} from "../services/authService";

const MIN_PASSWORD_LENGTH = 6;
const NOTICE_KEY = "uphar_password_notice";

type Notice = { kind: "success" | "error"; text: string };

/**
 * Verifying the code signs the customer in, which swaps the logged-out page for
 * the account dashboard before this form can show a result. The result is kept
 * here for one read so the dashboard can show it.
 */
export function takePasswordNotice(): Notice | null {
  try {
    const raw = sessionStorage.getItem(NOTICE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(NOTICE_KEY);
    return JSON.parse(raw) as Notice;
  } catch {
    return null;
  }
}

function keepPasswordNotice(notice: Notice) {
  try {
    sessionStorage.setItem(NOTICE_KEY, JSON.stringify(notice));
  } catch {
    // Private mode without storage: the form's own message still shows when it can.
  }
}

type PasswordCodeFormProps = {
  /** "forgot" asks for the email; "change" uses the signed-in customer's email. */
  mode: "forgot" | "change";
  onCancel?: () => void;
  onDone?: () => void;
};

export default function PasswordCodeForm({ mode, onCancel, onDone }: PasswordCodeFormProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "change") return;
    getSignedInEmail()
      .then((signedInEmail) => setEmail(signedInEmail ?? ""))
      .catch(() => setEmail(""));
  }, [mode]);

  const clearMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const handleSendCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearMessages();

    if (!email.trim()) {
      setError(
        mode === "change"
          ? "Your account has no email address. Please contact support."
          : "Please enter your email address."
      );
      return;
    }

    try {
      setLoading(true);
      await sendPasswordResetCode(email.trim());
      setCodeSent(true);
      setSuccess(
        mode === "change"
          ? `We have sent a code to ${email.trim()}. Enter it below with your new password. If you cannot see it, check your Spam or Junk folder.`
          : "If an account exists for this email, we have sent it a code. Enter it below with your new password. If you cannot see it, check your Spam or Junk folder."
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearMessages();

    if (!code.trim()) {
      setError("Please enter the code from your email.");
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      await resetPasswordWithCode(email.trim(), code.trim(), newPassword);
      const text = "Your password has been changed. Use the new password next time you sign in.";
      if (mode === "forgot") keepPasswordNotice({ kind: "success", text });
      setSuccess(text);
      setCodeSent(false);
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
      onDone?.();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Could not change the password. Please try again.";
      const text = /expired|invalid|token/i.test(message)
        ? "This code is wrong or has expired. Please request a new code."
        : message;
      // A right code signs the customer in even if saving the password then fails;
      // the dashboard replaces this form, so pass the reason on to it.
      if (mode === "forgot" && (await getSignedInEmail().catch(() => null))) {
        keepPasswordNotice({
          kind: "error",
          text: `${text} You are signed in, so you can set a new password with Change password below.`,
        });
      }
      setError(text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {!codeSent ? (
        <form onSubmit={handleSendCode} className="space-y-5">
          {mode === "forgot" ? (
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearMessages();
              }}
              placeholder="you@email.com"
              autoComplete="email"
            />
          ) : (
            <p className="text-sm leading-6 text-muted">
              We will send a code to{" "}
              <span className="font-medium text-primary">{email || "your email"}</span>. You will
              need it to set a new password.
            </p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Sending..." : "Send code"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-5">
          <Input
            label="Code from email"
            type="text"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              clearMessages();
            }}
            placeholder="Enter code"
            inputMode="numeric"
            autoComplete="one-time-code"
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              clearMessages();
            }}
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            autoComplete="new-password"
          />
          <Input
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearMessages();
            }}
            placeholder="Type it again"
            autoComplete="new-password"
          />

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Please wait..." : "Save new password"}
          </Button>

          <button
            type="button"
            onClick={() => {
              setCodeSent(false);
              setCode("");
              clearMessages();
            }}
            className="w-full text-center text-xs font-medium text-accent transition-colors duration-200 hover:text-primary"
          >
            {mode === "forgot" ? "Use a different email or request a new code" : "Request a new code"}
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-[16px] border border-primary/10 bg-primary/5 px-4 py-3 text-sm text-primary">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-[16px] border border-accent/15 bg-accent/5 px-4 py-3 text-sm text-accent">
          {success}
        </div>
      )}

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-medium text-accent transition-colors duration-200 hover:text-primary"
        >
          {mode === "forgot" ? "Back to sign in" : "Cancel"}
        </button>
      )}
    </div>
  );
}
