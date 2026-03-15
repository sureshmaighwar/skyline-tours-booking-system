/**
 * Contact form and FAQ API. Uses POST /api/contact/ and GET /api/faqs/ when available.
 */
import { api } from "./api";

export interface ContactFormPayload {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  attachment?: File | Blob | null;
}

export interface FaqItem {
  id: number | string;
  question: string;
  answer: string;
  category?: string;
  order?: number;
}

/** Submit contact form. POST /api/contact/ (multipart/form-data). */
export async function submitContactForm(payload: ContactFormPayload): Promise<void> {
  const body = new FormData();
  body.append("name", payload.name);
  body.append("email", payload.email);
  if (payload.phone) body.append("phone", payload.phone);
  body.append("subject", payload.subject);
  body.append("message", payload.message);
  if (payload.attachment) {
    const file = payload.attachment as Blob;
    body.append("attachment", file, (file as File).name || "attachment");
  }

  await api.post("/contact/", body);
}

/** Fetch FAQs from GET /api/faqs/. Returns empty array on error so UI can show default FAQs when backend is unreachable. */
export async function getFaqs(): Promise<FaqItem[]> {
  try {
    const { data } = await api.get<FaqItem[] | { results?: FaqItem[] }>("/faqs/");
    if (Array.isArray(data)) return data;
    if (data?.results) return data.results;
    return [];
  } catch {
    return [];
  }
}
