import { backendApiGet, backendApiPost, backendApiPut } from "@/lib/api/backend-api-client";
import type {
  CalculateCertificateRequest,
  CertificateCalculation,
  CertificateRates,
  RatePack,
  RatePreview,
  RateRevision,
  RateRevisionOverview,
} from "@/features/wealth/types/sanchayapatra-types";

const NO_STORE = { cache: "no-store" } as RequestInit;
export const SANCHAYAPATRA_RATES_PATH = "/wealth/sanchayapatra/rates";

export const getCertificateRates = () => backendApiGet<CertificateRates>(SANCHAYAPATRA_RATES_PATH, undefined, NO_STORE);

export const calculateCertificate = (request: CalculateCertificateRequest, signal?: AbortSignal) =>
  backendApiPost<CertificateCalculation>("/wealth/sanchayapatra/calculate", request, { signal });

const ADMIN = "/admin/sanchayapatra";
type DraftVersion = { edit_version: number; content_hash: string; reason: string };

export const getRateRevisions = () => backendApiGet<RateRevisionOverview>(`${ADMIN}/revisions`, undefined, NO_STORE);
export const getRateRevision = (id: string) => backendApiGet<RateRevision>(`${ADMIN}/revisions/${id}`, undefined, NO_STORE);
export const createRateDraft = (body: { mode: "correct"; revision_id: string } | { mode: "next" }) =>
  backendApiPost<RateRevision>(`${ADMIN}/drafts`, body);
export const saveRateDraft = (id: string, body: { edit_version: number; rules: RatePack }) =>
  backendApiPut<RateRevision>(`${ADMIN}/drafts/${id}`, body);
export const previewRateDraft = (id: string) => backendApiGet<RatePreview>(`${ADMIN}/drafts/${id}/preview`, undefined, NO_STORE);
export const discardRateDraft = (id: string, body: DraftVersion) =>
  backendApiPost<RateRevision>(`${ADMIN}/drafts/${id}/discard`, body);
export const publishRateDraft = (id: string, body: DraftVersion & { compared_with_notice: true; acknowledge_warnings: boolean }) =>
  backendApiPost<RateRevision>(`${ADMIN}/drafts/${id}/publish`, body);
