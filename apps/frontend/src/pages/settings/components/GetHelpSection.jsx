import { useSearchParams } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Phone, ImagePlus, X, Send, CheckCircle, Clock } from "lucide-react";
import { createTicketApi, getMyTicketsApi } from "../../../Api/supportApi";

const SUPPORT_PHONE = "9778253982";

const GetHelpSection = () => {
  const [params] = useSearchParams();
  const privacy = params.get("privacy");
  const request = privacy === "deletion" ? "Data deletion" : privacy === "access" ? "Data access or correction" : "";
  const [description, setDescription] = useState("");
  const [screenshot, setScreenshot] = useState(null);
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const fileRef = useRef(null);

  useEffect(() => {
    getMyTicketsApi()
      .then((res) => setTickets(res.data.tickets))
      .catch(() => {})
      .finally(() => setLoadingTickets(false));
  }, []);

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB — must match upload middleware

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      setError("Screenshot must be under 5 MB.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setError(null);
    setScreenshot(file);
    setPreview(URL.createObjectURL(file));
  };

  const removeFile = () => {
    setScreenshot(null);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setError("Please describe your issue before submitting.");
      return;
    }
    setError(null);
    setSubmitting(true);

    const formData = new FormData();
    formData.append("description", request ? `[${request}] ${description.trim()}` : description.trim());
    if (screenshot) formData.append("screenshot", screenshot);

    try {
      const res = await createTicketApi(formData);
      setTickets((prev) => [res.data.ticket, ...prev]);
      setDescription("");
      removeFile();
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      const msg = err?.response?.data?.error;
      setError(msg || "Failed to submit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg animate-in fade-in duration-500">
      <div className="mb-8 pb-5 border-b border-zinc-100">
        <h2 className="text-xl font-light tracking-tight text-zinc-900">
          Get <span className="font-semibold text-indigo-600">Help</span>
        </h2>
        <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.15em] mt-1">
          Contact support or report an issue
        </p>
      </div>

      {/* Phone contact */}
      <a
        href={`tel:${SUPPORT_PHONE}`}
        className="flex items-center gap-3 px-4 py-3.5 border border-zinc-100 bg-white hover:border-indigo-200 hover:bg-indigo-50/40 transition-all group mb-6"
      >
        <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center flex-shrink-0 group-hover:bg-indigo-100 transition-colors">
          <Phone size={14} className="text-indigo-600" />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500">
            Call Support
          </p>
          <p className="text-[13px] font-semibold text-zinc-900 tracking-wide">
            +91 {SUPPORT_PHONE.slice(0, 5)} {SUPPORT_PHONE.slice(5)}
          </p>
        </div>
      </a>

      {/* Divider */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex-1 h-px bg-zinc-100" />
        <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500">
          or report an issue
        </span>
        <div className="flex-1 h-px bg-zinc-100" />
      </div>

      {/* Form */}
      <div className="space-y-4">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550 block mb-1.5">
            Describe your issue
          </label>
            {request && <p className="mb-2 text-sm">{request} request. Identify your workspace and the records involved. Leave out passwords, tokens and chat transcripts.</p>}
          <textarea
            value={description}
            onChange={(e) => { setDescription(e.target.value); setError(null); }}
            placeholder="Tell us what's going wrong — the more detail, the faster we can help."
            rows={4}
            className="w-full border border-zinc-200 px-3 py-2.5 text-[13px] text-zinc-900 bg-white focus:border-indigo-500 outline-none resize-none transition-colors"
          />
        </div>

        {/* Screenshot upload */}
        <div>
          <label className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-550 block mb-1.5">
            Screenshot{" "}
            <span className="text-zinc-450 normal-case font-normal tracking-normal">
              (optional · max 5 MB)
            </span>
          </label>

          {preview ? (
            <div className="relative inline-block">
              <img
                src={preview}
                alt="screenshot"
                className="h-24 w-auto border border-zinc-200 object-cover"
              />
              <button
                onClick={removeFile}
                className="absolute -top-2 -right-2 w-5 h-5 bg-zinc-900 text-white rounded-full flex items-center justify-center hover:bg-red-500 transition-colors"
              >
                <X size={10} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 px-3 py-2 border border-dashed border-zinc-200 text-zinc-550 hover:border-indigo-300 hover:text-indigo-500 transition-colors text-[11px] font-medium"
            >
              <ImagePlus size={13} />
              Attach screenshot
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFile}
          />
        </div>

        {error && (
          <p className="text-[11px] text-red-500 font-medium">{error}</p>
        )}

        <button
          onClick={handleSubmit}
          disabled={submitting || submitted}
          className={`flex items-center gap-2 px-6 py-2.5 text-[10px] font-bold uppercase tracking-widest transition-all active:scale-95 disabled:opacity-60 ${
            submitted
              ? "bg-emerald-600 text-white"
              : "bg-zinc-900 text-white hover:bg-indigo-600"
          }`}
        >
          {submitted ? (
            <><CheckCircle size={12} /> Submitted</>
          ) : (
            <><Send size={12} /> {submitting ? "Sending..." : "Submit Issue"}</>
          )}
        </button>
      </div>

      {/* Past tickets */}
      <div className="mt-10">
        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-500 mb-3">
          Your submissions
        </p>

        {loadingTickets ? (
          <p className="text-[12px] text-zinc-300 animate-pulse">Loading...</p>
        ) : tickets.length === 0 ? (
          <p className="text-[12px] text-zinc-500">No submissions yet.</p>
        ) : (
          <div className="border border-zinc-100 divide-y divide-zinc-50">
            {tickets.map((t) => (
              <div key={t._id} className="px-4 py-3 bg-white flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[12px] text-zinc-700 line-clamp-2">{t.description}</p>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    {new Date(t.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric", month: "short", year: "numeric",
                    })}
                  </p>
                </div>
                <span
                  className={`flex-shrink-0 flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest px-2 py-1 ${
                    t.status === "resolved"
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-amber-50 text-amber-600"
                  }`}
                >
                  {t.status === "resolved" ? (
                    <CheckCircle size={9} />
                  ) : (
                    <Clock size={9} />
                  )}
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default GetHelpSection;
