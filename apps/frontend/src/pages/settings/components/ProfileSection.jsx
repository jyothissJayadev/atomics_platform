import { useState, useRef, useEffect } from "react";
import { Camera, Pencil, X, Check, Lock } from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import { getMeApi, updateMeApi } from "../../../Api/authApi";
import { setAuth } from "../../../store/authSlice";

const ProfileSection = () => {
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();

  const [profile, setProfile] = useState({
    name: user?.name || "",
    phone: "",
  });
  const [drafts, setDrafts] = useState({});
  const [editing, setEditing] = useState(null); // "name" | "phone"
  const [saving, setSaving] = useState(false);
  const [savedField, setSavedField] = useState(null);
  const [fieldError, setFieldError] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(
    user?.avatar || user?.picture || null
  );
  const fileRef = useRef(null);

  // Fetch full profile to get phone
  useEffect(() => {
    getMeApi()
      .then((res) => {
        const u = res.data.user;
        setProfile({ name: u.name || "", phone: u.phone || "" });
      })
      .catch(() => {});
  }, []);

  const initials = profile.name
    ? profile.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
    : "U";

  const startEdit = (field) => {
    setDrafts((prev) => ({ ...prev, [field]: profile[field] }));
    setFieldError(null);
    setEditing(field);
  };

  const cancelEdit = () => {
    setEditing(null);
    setDrafts({});
    setFieldError(null);
  };

  const saveField = async (field) => {
    const value = drafts[field]?.trim();
    if (!value || value === profile[field]) {
      cancelEdit();
      return;
    }

    if (field === "phone") {
      const digits = value.replace(/\D/g, "");
      if (digits.length !== 10) {
        setFieldError("Phone number must be exactly 10 digits.");
        return;
      }
      if (!/^[6-9]\d{9}$/.test(digits)) {
        setFieldError("Enter a valid mobile number starting with 6, 7, 8, or 9.");
        return;
      }
    }
    setSaving(true);
    try {
      const res = await updateMeApi({ [field]: value });
      const updated = res.data.user;
      setProfile((prev) => ({ ...prev, [field]: updated[field] || value }));
      // Sync Redux so sidebar name updates live
      dispatch(setAuth({ user: { ...user, ...updated } }));
      setSavedField(field);
      setTimeout(() => setSavedField(null), 2000);
    } catch {
      // silently ignore — keep editing open
    } finally {
      setSaving(false);
      setEditing(null);
      setDrafts({});
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarPreview(URL.createObjectURL(file));
    // TODO: upload to storage + PATCH avatar URL
  };

  return (
    <div className="max-w-lg animate-in fade-in duration-500">
      <div className="mb-8 pb-5 border-b border-zinc-100">
        <h2 className="text-xl font-light tracking-tight text-zinc-900">
          Profile <span className="font-semibold text-indigo-600">Account</span>
        </h2>
        <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
          Manage your personal information
        </p>
      </div>

      {/* Avatar */}
      <div className="mb-8 flex items-center gap-5">
        <div
          className="relative w-16 h-16 rounded-full overflow-hidden bg-indigo-600 flex items-center justify-center cursor-pointer group flex-shrink-0"
          onClick={() => fileRef.current?.click()}
        >
          {avatarPreview ? (
            <img src={avatarPreview} alt={profile.name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-sm font-bold text-white">{initials}</span>
          )}
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera size={16} className="text-white" />
          </div>
        </div>
        <div>
          <button
            onClick={() => fileRef.current?.click()}
            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
          >
            Change photo
          </button>
          <p className="text-[10px] text-zinc-500 mt-0.5">JPG, PNG · max 2MB</p>
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
      </div>

      {/* Fields */}
      <div className="border border-zinc-100 divide-y divide-zinc-50">
        {/* Name */}
        <FieldRow
          label="Full Name"
          field="name"
          value={profile.name}
          draft={drafts.name ?? ""}
          isEditing={editing === "name"}
          isSaved={savedField === "name"}
          isSaving={saving && editing === "name"}
          onEdit={() => startEdit("name")}
          onCancel={cancelEdit}
          onSave={() => saveField("name")}
          onDraftChange={(v) => setDrafts((p) => ({ ...p, name: v }))}
          error={null}
        />

        {/* Email — read only, Google managed */}
        <div className="flex items-center justify-between px-4 py-3.5 bg-white">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500 mb-1">
              Email
            </p>
            <p className="text-[13px] text-zinc-900">{user?.email}</p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 font-medium">
            <Lock size={10} />
            Google managed
          </div>
        </div>

        {/* Phone */}
        <FieldRow
          label="Phone"
          field="phone"
          value={profile.phone || "—"}
          draft={drafts.phone ?? ""}
          isEditing={editing === "phone"}
          isSaved={savedField === "phone"}
          isSaving={saving && editing === "phone"}
          onEdit={() => startEdit("phone")}
          onCancel={cancelEdit}
          onSave={() => saveField("phone")}
          onDraftChange={(v) => { setFieldError(null); setDrafts((p) => ({ ...p, phone: v })); }}
          inputType="tel"
          placeholder="10-digit number"
          error={fieldError}
          maxLength={10}
          numericOnly
        />
      </div>
    </div>
  );
};

const FieldRow = ({
  label,
  value,
  draft,
  isEditing,
  isSaved,
  isSaving,
  onEdit,
  onCancel,
  onSave,
  onDraftChange,
  inputType = "text",
  placeholder = "",
  error = null,
  maxLength,
  numericOnly = false,
}) => (
  <div className="px-4 py-3.5 bg-white hover:bg-zinc-50/40 transition-colors">
    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500 mb-1.5">
      {label}
    </p>

    {isEditing ? (
      <div>
        <div className="flex items-center gap-2">
          <input
            type={inputType}
            value={draft}
            onChange={(e) => {
              let v = e.target.value;
              if (numericOnly) v = v.replace(/\D/g, "");
              if (maxLength) v = v.slice(0, maxLength);
              onDraftChange(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSave();
              if (e.key === "Escape") onCancel();
            }}
            placeholder={placeholder}
            autoFocus
            className={`flex-1 border px-2.5 py-1.5 text-[13px] text-zinc-900 bg-white outline-none transition-colors ${
              error ? "border-red-400 focus:border-red-500" : "border-indigo-300 focus:border-indigo-500"
            }`}
          />
          <button
            onClick={onSave}
            disabled={isSaving}
            className="w-7 h-7 flex items-center justify-center bg-indigo-600 text-white hover:bg-indigo-700 transition-colors flex-shrink-0 disabled:opacity-50"
          >
            <Check size={13} />
          </button>
          <button
            onClick={onCancel}
            className="w-7 h-7 flex items-center justify-center text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100 transition-colors flex-shrink-0"
          >
            <X size={13} />
          </button>
        </div>
        {error && (
          <p className="mt-1.5 text-[11px] text-red-500 font-medium">{error}</p>
        )}
      </div>
    ) : (
      <div className="flex items-center justify-between group">
        <span className={`text-[13px] ${isSaved ? "text-emerald-600 font-medium" : "text-zinc-900"}`}>
          {isSaved ? "Saved" : value}
        </span>
        <button
          onClick={onEdit}
          className="flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-indigo-600 transition-colors opacity-100 md:opacity-0 md:group-hover:opacity-100"
        >
          <Pencil size={10} />
          Edit
        </button>
      </div>
    )}
  </div>
);

export default ProfileSection;
