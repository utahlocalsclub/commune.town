import { base44 } from "@/api/base44Client";

// All credit-spending AI integrations (LLM, data extraction, transcription,
// speech, image/video generation, email, private-file signing) run through
// these backend functions — server-side each call is authenticated and its
// inputs validated, so integration credits can't be spent by an
// unauthenticated or arbitrary client call. File uploads
// (UploadPublicFile / UploadPrivateFile) stay client-side.

const call = async (fn, payload) => {
  const res = await base44.functions.invoke(fn, payload);
  return res?.data ?? {};
};

// InvokeLLM — the model's reply as text, or a parsed object when
// response_json_schema is passed (same shape the integration returned).
export const invokeAi = async (params) => (await call("aiAssist", params)).result;

// ExtractDataFromUploadedFile — { status, details, output }
export const invokeAiExtract = (params) => call("aiExtractData", params);

// TranscribeAudio — the transcript as plain text
export const invokeAiTranscribe = async (params) => (await call("aiTranscribe", params)).result;

// GenerateSpeech / GenerateImage / GenerateVideo — { url }
export const invokeAiSpeak = (params) => call("aiSpeak", params);
export const invokeAiImage = (params) => call("aiImage", params);
export const invokeAiVideo = (params) => call("aiVideo", params);

// CreateFileSignedUrl — { signed_url }
export const invokeSignedUrl = (params) => call("mediaSignedUrl", params);

// SendEmail — signed-in surfaces only; the server validates the recipient
export const invokeSendEmail = (params) => call("sendAppEmail", params);