"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { roleForAccountType, type AccountType } from "../lib/account-type";
import { registerAccount, verifyEmail, verifyPhone } from "../lib/api";
import { useSession } from "../lib/session";

type Step = "type" | "form" | "verify" | "done";

const ACCOUNT_TYPES: {
  value: AccountType;
  title: string;
  icon: string;
  description: string;
}[] = [
  {
    value: "INDIVIDUAL",
    title: "Individual",
    icon: "👤",
    description: "Manage your personal trust score and participate in verification groups with peers.",
  },
  {
    value: "BUSINESS",
    title: "Business",
    icon: "🏪",
    description: "Handle invoicing, trade agreements, and credit sales with institutional reliability.",
  },
  {
    value: "COOPERATIVE",
    title: "Cooperative",
    icon: "👥",
    description: "Manage contribution circles and community-based lending with full transparency.",
  },
];

const SIGNUP_STEPS: { id: Step; label: string }[] = [
  { id: "type", label: "Account type" },
  { id: "form", label: "Your details" },
  { id: "verify", label: "Verify" },
];

function SignupStepIndicator({ current }: { current: Step }) {
  const currentIndex = current === "done" ? SIGNUP_STEPS.length : SIGNUP_STEPS.findIndex((s) => s.id === current);
  return (
    <ol aria-label="Signup progress" className="signup-steps">
      {SIGNUP_STEPS.map((stepDef, index) => {
        const state = index < currentIndex ? "done" : index === currentIndex ? "active" : "upcoming";
        return (
          <li aria-current={state === "active" ? "step" : undefined} className={`signup-step ${state}`} key={stepDef.id}>
            <span className="signup-step-dot">{state === "done" ? "✓" : index + 1}</span>
            <span className="signup-step-label">{stepDef.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function postSignupRouteFor(type: AccountType): string {
  switch (type) {
    case "COOPERATIVE":
      return "/cooperatives";
    case "BUSINESS":
      return "/trade-credit";
    default:
      return "/dashboard";
  }
}

type AccountTypeOption = (typeof ACCOUNT_TYPES)[number];

function AccountTypeCarousel({
  options,
  value,
  onChange,
}: {
  options: AccountTypeOption[];
  value: AccountType | null;
  onChange: (next: AccountType) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [visibleIndex, setVisibleIndex] = useState(0);

  // Track which card is centered in the scroll container so dots/nav and the
  // .data-snap-inactive scale animation stay in sync with the user's swipe.
  // Plain scroll listener — IntersectionObserver was flaky with smooth-scroll snap.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const recompute = () => {
      const trackRect = track.getBoundingClientRect();
      const trackCenter = trackRect.left + trackRect.width / 2;
      let bestIndex = 0;
      let bestDistance = Infinity;
      cardRefs.current.forEach((node, index) => {
        if (!node) return;
        const cardRect = node.getBoundingClientRect();
        const cardCenter = cardRect.left + cardRect.width / 2;
        const distance = Math.abs(cardCenter - trackCenter);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      });
      setVisibleIndex((prev) => (prev === bestIndex ? prev : bestIndex));
      onChange(options[bestIndex].value);
    };
    recompute();
    track.addEventListener("scroll", recompute, { passive: true });
    window.addEventListener("resize", recompute);
    return () => {
      track.removeEventListener("scroll", recompute);
      window.removeEventListener("resize", recompute);
    };
  }, [onChange, options]);

  function scrollToIndex(index: number) {
    const node = cardRefs.current[index];
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }

  return (
    <div className="account-type-carousel">
      <div className="account-type-grid" ref={trackRef} role="radiogroup" aria-label="Account type">
        {options.map((option, index) => {
          const selected = value === option.value;
          const inactive = index !== visibleIndex;
          return (
            <button
              aria-checked={selected}
              className={`account-type-card${selected ? " selected" : ""}`}
              data-snap-inactive={inactive ? "true" : "false"}
              key={option.value}
              onClick={() => {
                onChange(option.value);
                scrollToIndex(index);
              }}
              ref={(node) => { cardRefs.current[index] = node; }}
              role="radio"
              type="button"
            >
              <span aria-hidden="true" className="account-type-icon">{option.icon}</span>
              <strong>{option.title}</strong>
              <small>{option.description}</small>
            </button>
          );
        })}
      </div>
      <div className="account-type-nav" aria-hidden="true">
        <button disabled={visibleIndex === 0} onClick={() => scrollToIndex(visibleIndex - 1)} type="button">‹</button>
        <button disabled={visibleIndex === options.length - 1} onClick={() => scrollToIndex(visibleIndex + 1)} type="button">›</button>
      </div>
      <div className="account-type-dots" role="tablist" aria-label="Account type pager">
        {options.map((option, index) => (
          <button
            aria-current={index === visibleIndex}
            aria-label={`Show ${option.title}`}
            key={option.value}
            onClick={() => scrollToIndex(index)}
            type="button"
          />
        ))}
      </div>
    </div>
  );
}

export default function SignUpPage() {
  const router = useRouter();
  const { signIn } = useSession();
  const [step, setStep] = useState<Step>("type");
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");

  const [emailToken, setEmailToken] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [devCodesShown, setDevCodesShown] = useState(false);

  function onPickType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountType) return;
    setStep("form");
  }

  async function onRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await registerAccount({
        firstName,
        lastName,
        email,
        phone,
        password,
        role: accountType ? roleForAccountType(accountType) : undefined,
        businessName: accountType === "BUSINESS" && businessName.trim() ? businessName.trim() : undefined,
      });
      // Mock delivery (dev/demo) returns the codes so signup can complete
      // without a real inbox; production sends them to email/phone only.
      if (result?.devVerification) {
        setEmailToken(result.devVerification.emailCode ?? "");
        setPhoneOtp(result.devVerification.phoneCode ?? "");
        setDevCodesShown(true);
      }
      setStep("verify");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await verifyEmail(email, emailToken);
      await verifyPhone(phone, phoneOtp);
      // The account type is persisted server-side as the user's role (sent at
      // registration), so the session drives what each account sees — no
      // client-side account-type storage needed.
      const next = await signIn(email, password);
      if (next) {
        router.replace(accountType ? postSignupRouteFor(accountType) : "/dashboard");
      } else {
        setStep("done");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedTypeMeta = ACCOUNT_TYPES.find((option) => option.value === accountType);

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>Assist NG</strong>
            <small>Financial Trust Infrastructure</small>
          </span>
        </div>
        <div>
          <p className="eyebrow">Get started</p>
          <h1>Join the Trust Network.</h1>
          <p style={{ maxWidth: 480 }}>
            Create an account and complete verification to start lending, joining cooperatives, and using trade credit.
          </p>
        </div>
        <div className="signup-note">
          <strong>What you'll need</strong>
          <span>A working email, a Nigerian phone number, and a password of at least 8 characters.</span>
        </div>
      </section>

      <section className="auth-panel">
        <SignupStepIndicator current={step} />
        {step === "type" ? (
          <form className="auth-form" onSubmit={onPickType}>
            <AccountTypeCarousel
              onChange={setAccountType}
              options={ACCOUNT_TYPES}
              value={accountType}
            />
            <button className="pp-pill-button primary" disabled={!accountType} type="submit">
              Continue
            </button>
            <p style={{ textAlign: "center", fontSize: 13, color: "var(--on-surface-variant)", margin: 0 }}>
              Already have an account?{" "}
              <Link href="/signin" style={{ color: "var(--primary)", fontWeight: 700 }}>Log in</Link>
            </p>
          </form>
        ) : null}

        {step === "form" ? (
          <form className="auth-form" onSubmit={onRegister}>
            <div>
              <p className="eyebrow">
                {selectedTypeMeta?.title} account
                <button
                  onClick={() => setStep("type")}
                  style={{ background: "none", border: "none", color: "var(--primary)", fontWeight: 700, marginLeft: 8, cursor: "pointer", padding: 0 }}
                  type="button"
                >
                  Change
                </button>
              </p>
              <h2 style={{ marginBottom: 6 }}>Create your account</h2>
              <p style={{ color: "var(--on-surface-variant)", fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                {selectedTypeMeta?.description}
              </p>
            </div>
            <label>
              <span>First name</span>
              <input onChange={(event) => setFirstName(event.target.value)} required value={firstName} />
            </label>
            <label>
              <span>Last name</span>
              <input onChange={(event) => setLastName(event.target.value)} required value={lastName} />
            </label>
            {accountType === "BUSINESS" ? (
              <label>
                <span>Business name (as your customers know it)</span>
                <input onChange={(event) => setBusinessName(event.target.value)} value={businessName} />
              </label>
            ) : null}
            <label>
              <span>Email</span>
              <input
                autoComplete="email"
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
            <label>
              <span>Phone number</span>
              <input
                autoComplete="tel"
                inputMode="tel"
                onChange={(event) => setPhone(event.target.value)}
                placeholder="0803 123 4567"
                required
                type="tel"
                value={phone}
              />
            </label>
            <label>
              <span>Password (at least 8 characters)</span>
              <input
                autoComplete="new-password"
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
            {error ? <p className="form-error">{error}</p> : null}
            <button className="pp-pill-button primary" disabled={submitting} type="submit">
              {submitting ? "Creating…" : "Continue"}
            </button>
            <p style={{ textAlign: "center", fontSize: 13, color: "var(--on-surface-variant)", margin: 0 }}>
              Already have an account?{" "}
              <Link href="/signin" style={{ color: "var(--primary)", fontWeight: 700 }}>Log in</Link>
            </p>
          </form>
        ) : null}

        {step === "verify" ? (
          <form className="auth-form" onSubmit={onVerify}>
            <div>
              <h2>Verify email and phone</h2>
              <p style={{ color: "var(--on-surface-variant)", fontSize: 13 }}>
                {devCodesShown
                  ? "Dev environment: the codes below were pre-filled for you. In production they arrive by email and SMS."
                  : "Enter the codes we sent to your email and phone."}
              </p>
            </div>
            <label>
              <span>Email verification token</span>
              <input
                minLength={4}
                onChange={(event) => setEmailToken(event.target.value)}
                placeholder="1234"
                required
                value={emailToken}
              />
            </label>
            <label>
              <span>Phone OTP</span>
              <input
                inputMode="numeric"
                minLength={4}
                onChange={(event) => setPhoneOtp(event.target.value)}
                placeholder="1234"
                required
                value={phoneOtp}
              />
            </label>
            {error ? <p className="form-error">{error}</p> : null}
            <button className="pp-pill-button primary" disabled={submitting} type="submit">
              {submitting ? "Verifying…" : "Verify and sign in"}
            </button>
          </form>
        ) : null}

        {step === "done" ? (
          <div className="auth-form">
            <h2>Account ready</h2>
            <p>Sign in to continue.</p>
            <Link className="pp-pill-button primary" href="/signin" style={{ textDecoration: "none" }}>
              Go to sign in
            </Link>
          </div>
        ) : null}
      </section>
    </main>
  );
}
