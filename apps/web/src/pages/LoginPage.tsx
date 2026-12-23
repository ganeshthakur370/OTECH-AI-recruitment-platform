import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import AuthBackground from "@/components/LaserFlow/AuthBackground";
import { LogoMark } from "@/components/brand/LogoMark";
import { useAuthStore } from "@/lib/authStore";

export default function LoginPage() {
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    company: "",
    rememberMe: false,
  });
  const { login, register } = useAuthStore();

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (isSignUp && form.password !== form.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      if (isSignUp)
        await register(
          form.fullName.trim(),
          form.email.trim(),
          form.password,
          form.company.trim(),
        );
      else await login(form.email.trim(), form.password, form.rememberMe);
      navigate("/", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Authentication failed. Check your details and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-md border border-[#303039] bg-[#09090b] px-3 py-3 text-sm text-white outline-none transition-colors focus:border-[#6f84ff] focus:ring-2 focus:ring-[#1f3bff]/35";
  const labelClass =
    "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#a2a2ac]";

  return (
    <main className="relative min-h-[100svh] overflow-x-hidden bg-black px-4 pb-8 pt-5 text-white sm:px-6">
      <AuthBackground surfaceRef={cardRef} />
      <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-col items-center">
        <div className="mb-4 flex justify-center sm:mb-6">
          <LogoMark size={96} tone="blue" />
        </div>
        <section
          ref={cardRef}
          className="w-full rounded-[14px] border border-[#24242c] bg-[#0b0b0d]/95 p-5 shadow-[0_18px_70px_rgba(0,0,0,.4)] sm:p-8"
          aria-labelledby="auth-title"
        >
          <div className="mb-6 flex border-b border-[#24242c]">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(false);
                setError("");
              }}
              className={`min-h-10 border-b-2 px-4 text-xs font-semibold uppercase tracking-[0.08em] ${!isSignUp ? "border-[#1f3bff] text-white" : "border-transparent text-[#85858f]"}`}
              aria-pressed={!isSignUp}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSignUp(true);
                setError("");
              }}
              className={`min-h-10 border-b-2 px-4 text-xs font-semibold uppercase tracking-[0.08em] ${isSignUp ? "border-[#1f3bff] text-white" : "border-transparent text-[#85858f]"}`}
              aria-pressed={isSignUp}
            >
              Create account
            </button>
          </div>
          <div className="mb-5">
            <h1 id="auth-title" className="text-xl font-semibold">
              {isSignUp ? "Create your workspace" : "Sign in to OTech"}
            </h1>
            <p className="mt-1 text-sm text-[#8e8e98]">
              {isSignUp
                ? "Set up your recruitment workspace."
                : "Continue to your recruitment workspace."}
            </p>
          </div>
          {error && (
            <p
              className="mb-4 rounded-md border border-red-900/70 bg-red-950/40 px-3 py-2.5 text-sm text-red-300"
              role="alert"
            >
              {error}
            </p>
          )}
          <form
            onSubmit={(event) => void handleSubmit(event)}
            className="space-y-4"
          >
            {isSignUp && (
              <>
                <label className="block">
                  <span className={labelClass}>Full name</span>
                  <input
                    className={inputClass}
                    name="fullName"
                    value={form.fullName}
                    onChange={handleChange}
                    autoComplete="name"
                    minLength={2}
                    maxLength={120}
                    required
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Company</span>
                  <input
                    className={inputClass}
                    name="company"
                    value={form.company}
                    onChange={handleChange}
                    autoComplete="organization"
                    maxLength={120}
                  />
                </label>
              </>
            )}
            <label className="block">
              <span className={labelClass}>Email</span>
              <input
                className={inputClass}
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                autoComplete="email"
                maxLength={200}
                required
              />
            </label>
            <label className="block">
              <span className={labelClass}>Password</span>
              <span className="relative block">
                <input
                  className={`${inputClass} pr-11`}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={handleChange}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={128}
                  pattern={
                    isSignUp
                      ? "(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,128}"
                      : undefined
                  }
                  title={
                    isSignUp
                      ? "Use 8–128 characters with at least one uppercase letter, one lowercase letter, and one number."
                      : undefined
                  }
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#8e8e98] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6f84ff]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {isSignUp && (
              <label className="block">
                <span className={labelClass}>Confirm password</span>
                <input
                  className={inputClass}
                  name="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9]).{8,128}"
                  title="Use 8–128 characters with at least one uppercase letter, one lowercase letter, and one number."
                  required
                />
              </label>
            )}
            {!isSignUp && (
              <label className="flex items-center gap-2 text-sm text-[#b4b4bd]">
                <input
                  className="h-4 w-4 accent-[#1f3bff]"
                  name="rememberMe"
                  type="checkbox"
                  checked={form.rememberMe}
                  onChange={handleChange}
                />
                Remember me
              </label>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-2 min-h-11 w-full rounded-md bg-[#1f3bff] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#344dff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a5b1ff] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Please wait…"
                : isSignUp
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>
          {isSignUp && (
            <p className="mt-4 text-xs leading-5 text-[#898993]">
              Your account is private to your workspace. You remain responsible
              for all hiring decisions.
            </p>
          )}
        </section>
        <p className="mt-5 text-center text-[11px] text-[#666672]">
          OTech · Intelligent recruitment
        </p>
      </div>
    </main>
  );
}
