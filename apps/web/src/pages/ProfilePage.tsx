import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, UserRound, ImagePlus } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/authStore";
import { ProtectedImage } from "@/components/ProtectedImage";
import { useUnsavedChanges } from "@/hooks/unsavedChanges";

async function cropImageForUpload(
  file: File,
  kind: "avatar" | "cover",
): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const targetWidth = kind === "avatar" ? 512 : 1600;
  const targetHeight = kind === "avatar" ? 512 : 400;
  const targetRatio = targetWidth / targetHeight;
  const sourceRatio = bitmap.width / bitmap.height;
  let sourceWidth = bitmap.width;
  let sourceHeight = bitmap.height;
  let sourceX = 0;
  let sourceY = 0;
  if (sourceRatio > targetRatio) {
    sourceWidth = bitmap.height * targetRatio;
    sourceX = (bitmap.width - sourceWidth) / 2;
  } else {
    sourceHeight = bitmap.width / targetRatio;
    sourceY = (bitmap.height - sourceHeight) / 2;
  }
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Image crop is not supported by this browser.");
  }
  context.drawImage(
    bitmap,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    targetWidth,
    targetHeight,
  );
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error("Could not prepare the image.")),
      "image/jpeg",
      0.88,
    ),
  );
  return new File([blob], `${kind}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}

type Profile = {
  id: string;
  email: string;
  fullName: string;
  isDemo?: boolean;
  phone?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  department?: string | null;
  location?: string | null;
  intro?: string | null;
  linkedin?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  stats: {
    jobCount: number;
    resumeCount: number;
    shortlistedCount: number;
    interviewCount: number;
  };
};

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);
  const { data, isLoading, isError } = useQuery<Profile>({
    queryKey: ["profile"],
    queryFn: () => api.get<Profile>("/profile/me").then((r) => r.data),
  });
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    jobTitle: "",
    company: "",
    department: "",
    location: "",
    intro: "",
    linkedin: "",
  });
  const [message, setMessage] = useState("");
  const savedFormSnapshot = useRef("");
  useEffect(() => {
    if (data) {
      const nextForm = {
        fullName: data.fullName,
        phone: data.phone ?? "",
        jobTitle: data.jobTitle ?? "",
        company: data.company ?? "",
        department: data.department ?? "",
        location: data.location ?? "",
        intro: data.intro ?? "",
        linkedin: data.linkedin ?? "",
      };
      setForm(nextForm);
      savedFormSnapshot.current = JSON.stringify(nextForm);
    }
  }, [data]);
  const mutation = useMutation({
    mutationFn: () => api.patch("/profile/me", form),
    onSuccess: async (response) => {
      savedFormSnapshot.current = JSON.stringify(form);
      setMessage("Profile saved.");
      setUser({
        ...(useAuthStore.getState().user ?? {
          id: data?.id ?? "",
          email: data?.email ?? "",
          fullName: "",
        }),
        ...(response.data as Partial<Profile>),
      });
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });

  useUnsavedChanges(
    "profile-details",
    Boolean(
      savedFormSnapshot.current &&
      JSON.stringify(form) !== savedFormSnapshot.current,
    ),
  );

  const imageMutation = useMutation({
    mutationFn: ({ kind, file }: { kind: "avatar" | "cover"; file: File }) => {
      const body = new FormData();
      body.append("image", file);
      return api.upload(`/profile/media/${kind}`, body);
    },
    onSuccess: async (response) => {
      setMessage("Image updated.");
      setUser({
        ...(useAuthStore.getState().user ?? {
          id: data?.id ?? "",
          email: data?.email ?? "",
          fullName: "",
        }),
        ...(response.data as Partial<Profile>),
      });
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });

  if (isLoading) return <div className="card h-72 animate-pulse" />;
  if (isError || !data)
    return (
      <section className="card">
        <p className="text-sm text-muted">Profile could not be loaded.</p>
      </section>
    );
  const onChange = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Profile</h1>
        <p className="text-sm text-muted mt-1">
          Your recruiter identity and workspace information.
        </p>
      </div>
      <section className="card p-0 !overflow-visible">
        <div className="h-28 bg-ink relative isolate rounded-t-md">
          <div className="absolute inset-0 overflow-hidden rounded-t-md">
            {data.coverUrl && (
              <ProtectedImage
                src={data.coverUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
          </div>
          <div className="absolute -bottom-8 left-5 z-20 w-20 h-20 shrink-0 aspect-square rounded-full border-4 border-white bg-tint shadow-sm flex items-center justify-center overflow-hidden">
            {data.avatarUrl ? (
              <ProtectedImage
                src={data.avatarUrl}
                alt="Profile"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserRound className="w-8 h-8 text-muted" />
            )}
          </div>
        </div>
        <div className="pt-14 px-5 pb-5">
          <h2 className="font-semibold">{data.fullName}</h2>
          <p className="text-sm text-muted">{data.email}</p>
          {data.isDemo && (
            <p className="mt-2 inline-flex rounded border border-hairline bg-tint px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Demo workspace · sample records
            </p>
          )}
          <div className="flex flex-wrap gap-3 mt-3">
            <label className="btn-secondary cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              Update avatar
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    void cropImageForUpload(file, "avatar")
                      .then((cropped) =>
                        imageMutation.mutate({ kind: "avatar", file: cropped }),
                      )
                      .catch((error: unknown) =>
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : "Could not crop image.",
                        ),
                      );
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <label className="btn-secondary cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              Update cover
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    void cropImageForUpload(file, "cover")
                      .then((cropped) =>
                        imageMutation.mutate({ kind: "cover", file: cropped }),
                      )
                      .catch((error: unknown) =>
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : "Could not crop image.",
                        ),
                      );
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>
          {imageMutation.isPending && (
            <p className="text-xs text-muted mt-2">Uploading image…</p>
          )}
          {imageMutation.isError && (
            <p className="text-xs text-red-600 mt-2">
              {imageMutation.error instanceof Error
                ? imageMutation.error.message
                : "Image upload failed."}
            </p>
          )}
        </div>
      </section>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setMessage("");
          mutation.mutate();
        }}
        className="card space-y-4"
      >
        <h2 className="font-semibold">Personal details</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              ["fullName", "Full name"],
              ["phone", "Phone"],
              ["jobTitle", "Job title"],
              ["company", "Company"],
              ["department", "Department"],
              ["location", "Location"],
              ["linkedin", "LinkedIn URL"],
            ] as Array<[keyof typeof form, string]>
          ).map(([key, label]) => (
            <label key={key} className="block text-xs text-muted">
              {label}
              <input
                value={form[key]}
                onChange={(event) => onChange(key, event.target.value)}
                className="input-base mt-1"
              />
            </label>
          ))}
        </div>
        <label className="block text-xs text-muted">
          Introduction
          <textarea
            rows={4}
            maxLength={2000}
            value={form.intro}
            onChange={(event) => onChange("intro", event.target.value)}
            className="input-base mt-1"
          />
        </label>
        {mutation.isError && (
          <p className="text-sm text-red-600">
            {mutation.error instanceof Error
              ? mutation.error.message
              : "Profile could not be saved."}
          </p>
        )}
        {message && (
          <p className="text-sm text-green-700" role="status">
            {message}
          </p>
        )}
        <button
          className="btn-primary"
          type="submit"
          disabled={mutation.isPending || form.fullName.trim().length < 2}
        >
          <Save className="w-4 h-4" />
          {mutation.isPending ? "Saving…" : "Save profile"}
        </button>
      </form>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Jobs created", data.stats.jobCount],
          ["Resumes processed", data.stats.resumeCount],
          ["Shortlisted", data.stats.shortlistedCount],
          ["Interviews", data.stats.interviewCount],
        ].map(([label, value]) => (
          <div key={label as string} className="card">
            <p className="text-xs text-muted">{label as string}</p>
            <p className="text-2xl font-semibold num mt-2">{value as number}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
