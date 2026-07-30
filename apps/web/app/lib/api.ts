import type {
  ApiEnvelope,
  BusinessCatalogListResponse,
  BusinessProfileResponse,
  CatalogImportResponse,
  CustomersListResponse,
  DocumentsListResponse,
  RecordDocumentResponse,
  AssistScoreResponse,
  PublicTrustProfileResponse,
  TrustSearchResponse,
  AuditAction,
  CommunitySignalType,
  CommunityTrustSignalResponse,
  CycleEvaluationResponse,
  CollectionMethod,
  ContributionPaymentResponse,
  ContributionFrequency,
  CooperativeAuditLogsResponse,
  CooperativeBulkAddMembersResponse,
  CooperativeDetailResponse,
  CooperativeInvitationCreateResponse,
  CooperativeInvitationRespondResponse,
  CooperativeMemberAddResponse,
  CooperativeMemberPromoteResponse,
  CooperativeMyInvitationsListResponse,
  CooperativeProposalCreateResponse,
  CooperativeProposalsListResponse,
  CooperativeProposalVoteResponse,
  CooperativeResponse,
  CooperativesListResponse,
  CooperativesOversightListResponse,
  CyclesListResponse,
  EnforcementMode,
  GovernanceProposalResponse,
  GovernanceProposalsListResponse,
  GroupDetailResponse,
  GroupInvitationResponse,
  GroupJoinRequestReviewResponse,
  GroupsListResponse,
  GroupStartResponse,
  GroupTrustTier,
  GroupVisibility,
  IdentityVerificationResponse,
  LoginResponse,
  AuditLogsListResponse,
  NotificationChannel,
  NotificationDeliveriesListResponse,
  NotificationDeliveryProcessResponse,
  NotificationDeliveryRetryResponse,
  NotificationDeliveryStatus,
  NotificationTemplateCatalogResponse,
  NotificationTemplateKey,
  NotificationTemplatePreviewResponse,
  NotificationTemplateTestSendHistoryResponse,
  NotificationTemplateTestSendResponse,
  NotificationTemplateVersionDiffResponse,
  NotificationTemplateVersionResponse,
  NotificationTemplateVersionsResponse,
  NotificationTemplateVersionStatus,
  NotificationType,
  NotificationReadResponse,
  NotificationsListResponse,
  AdminReportsListResponse,
  P2PAgreementActionResponse,
  P2PAgreementCreateResponse,
  P2PAgreementType,
  P2PPaymentMethod,
  P2PRepaymentSummary,
  P2PScheduleFrequency,
  P2PAgreementDetailResponse,
  P2PAgreementsMineListResponse,
  P2PAgreementsOversightListResponse,
  P2PSendDueRemindersResponse,
  TradeCreditAgreementActionResponse,
  TradeCreditAgreementCreateResponse,
  TradeCreditAgreementsMineListResponse,
  TradeCreditAgreementsOversightListResponse,
  TradeCreditBuyerLookupResponse,
  TradeCreditSendDueRemindersResponse,
  PayoutMethod,
  PayoutOrderMethod,
  PayoutProcessResponse,
  PublicGroup,
  ReportActionResponse,
  ReportCategory,
  ReportCreateResponse,
  ReportsMineListResponse,
  WalletDepositResponse,
  WalletResponse,
  WalletTransactionsListResponse,
  WalletWithdrawResponse
} from "@assist/shared";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3007/api";

export type AuditLogFilters = {
  action?: AuditAction | "ALL";
  actorUserId?: string;
  targetType?: string;
  take?: number;
};

export type NotificationFilters = {
  status?: "ALL" | "READ" | "UNREAD";
  type?: NotificationType | "ALL";
  take?: number;
};

export type NotificationDeliveryFilters = {
  channel?: NotificationChannel | "ALL";
  status?: NotificationDeliveryStatus | "ALL";
  take?: number;
};

export type NotificationTemplateTestSendFilters = NotificationDeliveryFilters & {
  templateKey?: NotificationTemplateKey | "ALL";
};

export type NotificationTemplateVersionFilters = {
  channel?: NotificationChannel | "ALL";
  locale?: string;
  take?: number;
  status?: NotificationTemplateVersionStatus | "ALL";
  templateKey?: NotificationTemplateKey | "ALL";
};

export type NotificationTemplatePayload = {
  channel: NotificationChannel;
  locale?: string;
  templateKey: NotificationTemplateKey;
  variables?: Record<string, string | number | boolean | null>;
};

export type NotificationTemplateVersionPayload = {
  body: string;
  channel: NotificationChannel;
  locale?: string;
  templateKey: NotificationTemplateKey;
  title: string;
};

function buildQueryString(filters: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === "" || value === "ALL") {
      return;
    }

    params.set(key, String(value).toLowerCase() === "read" || String(value).toLowerCase() === "unread"
      ? String(value).toLowerCase()
      : String(value));
  });

  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function login(email: string, password: string) {
  const response = await fetch(`${apiBaseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password })
  });

  const payload = (await response.json()) as ApiEnvelope<LoginResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to sign in.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty response.");
  }

  return payload.data;
}

export type RegisterPayload = {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  password: string;
  role?: "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN";
  businessName?: string;
};

export async function registerAccount(payload: RegisterPayload) {
  const response = await fetch(`${apiBaseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = (await response.json()) as ApiEnvelope<{
    user: unknown;
    nextStep: string;
    devVerification?: { emailCode?: string; phoneCode?: string };
  }>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to create account.");
  }
  return body.data;
}

export async function verifyEmail(email: string, token: string) {
  const response = await fetch(`${apiBaseUrl}/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, token })
  });
  const body = (await response.json()) as ApiEnvelope<{ nextStep: string }>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to verify email.");
  }
  return body.data;
}

export async function verifyPhone(phone: string, otp: string) {
  const response = await fetch(`${apiBaseUrl}/auth/verify-phone`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, otp })
  });
  const body = (await response.json()) as ApiEnvelope<{ nextStep: string }>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to verify phone.");
  }
  return body.data;
}

export async function forgotPassword(email: string) {
  const response = await fetch(`${apiBaseUrl}/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email })
  });
  const body = (await response.json()) as ApiEnvelope<{ nextStep: string; message: string }>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to request a password reset.");
  }
  return body.data;
}

export async function resetPassword(email: string, token: string, newPassword: string) {
  const response = await fetch(`${apiBaseUrl}/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, token, newPassword })
  });
  const body = (await response.json()) as ApiEnvelope<{ nextStep: string; message: string }>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to reset password.");
  }
  return body.data;
}

export type AdminOverview = {
  message: string;
  metrics: {
    registeredUsers: number;
    pendingVerifications: number;
    activeGroups: number;
  };
};

export async function getAdminOverview(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/admin/overview`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<AdminOverview>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load admin overview.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty admin overview.");
  }

  return payload.data;
}

export async function getAuditLogs(accessToken: string, filters: AuditLogFilters = {}) {
  const query = buildQueryString({
    action: filters.action,
    actorUserId: filters.actorUserId?.trim(),
    targetType: filters.targetType?.trim(),
    take: filters.take
  });
  const response = await fetch(`${apiBaseUrl}/admin/audit-logs${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<AuditLogsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load audit logs.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty audit log response.");
  }

  return payload.data;
}

export async function getNotifications(accessToken: string, filters: NotificationFilters = {}) {
  const query = buildQueryString({
    status: filters.status,
    type: filters.type,
    take: filters.take
  });
  const response = await fetch(`${apiBaseUrl}/notifications${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notifications.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification response.");
  }

  return payload.data;
}

export async function processNotificationDeliveries(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/deliveries/process`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationDeliveryProcessResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to process notification deliveries.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification delivery response.");
  }

  return payload.data;
}

export async function getNotificationDeliveries(
  accessToken: string,
  filters: NotificationDeliveryFilters = {}
) {
  const query = buildQueryString({
    channel: filters.channel,
    status: filters.status,
    take: filters.take
  });
  const response = await fetch(`${apiBaseUrl}/notifications/deliveries${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationDeliveriesListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notification deliveries.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification deliveries response.");
  }

  return payload.data;
}

export async function retryNotificationDelivery(accessToken: string, deliveryId: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/deliveries/${deliveryId}/retry`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationDeliveryRetryResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to retry notification delivery.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification delivery retry response.");
  }

  return payload.data;
}

export async function getNotificationTemplateCatalog(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/catalog`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateCatalogResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notification template catalog.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template catalog response.");
  }

  return payload.data;
}

export async function getNotificationTemplateVersions(
  accessToken: string,
  filters: NotificationTemplateVersionFilters = {}
) {
  const query = buildQueryString({
    channel: filters.channel,
    locale: filters.locale,
    status: filters.status,
    take: filters.take ?? 10,
    templateKey: filters.templateKey
  });
  const response = await fetch(`${apiBaseUrl}/notifications/templates/versions${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateVersionsResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notification template versions.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template versions response.");
  }

  return payload.data;
}

export async function createNotificationTemplateVersion(
  accessToken: string,
  body: NotificationTemplateVersionPayload
) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/versions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateVersionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create notification template version.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template version response.");
  }

  return payload.data;
}

export async function approveNotificationTemplateVersion(accessToken: string, versionId: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/versions/${versionId}/approve`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateVersionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to approve notification template version.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template version approval response.");
  }

  return payload.data;
}

export async function getNotificationTemplateVersionDiff(
  accessToken: string,
  versionId: string,
  againstId?: string
) {
  const query = buildQueryString({ againstId });
  const response = await fetch(`${apiBaseUrl}/notifications/templates/versions/${versionId}/diff${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateVersionDiffResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notification template version diff.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template version diff response.");
  }

  return payload.data;
}

export async function restoreNotificationTemplateVersionDraft(accessToken: string, versionId: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/versions/${versionId}/restore-draft`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateVersionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create notification template rollback draft.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template rollback draft response.");
  }

  return payload.data;
}

export async function previewNotificationTemplate(
  accessToken: string,
  body: NotificationTemplatePayload
) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/preview`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplatePreviewResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to preview notification template.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template preview response.");
  }

  return payload.data;
}

export async function sendNotificationTemplateTest(
  accessToken: string,
  body: NotificationTemplatePayload
) {
  const response = await fetch(`${apiBaseUrl}/notifications/templates/test-send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateTestSendResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to send notification template test.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template test response.");
  }

  return payload.data;
}

export async function getNotificationTemplateTestSends(
  accessToken: string,
  filters: NotificationTemplateTestSendFilters = {}
) {
  const query = buildQueryString({
    channel: filters.channel,
    status: filters.status,
    take: filters.take ?? 5,
    templateKey: filters.templateKey
  });
  const response = await fetch(`${apiBaseUrl}/notifications/templates/test-sends${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationTemplateTestSendHistoryResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load notification template test sends.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification template test-send history response.");
  }

  return payload.data;
}

export async function markNotificationRead(accessToken: string, notificationId: string) {
  const response = await fetch(`${apiBaseUrl}/notifications/${notificationId}/read`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<NotificationReadResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to mark notification read.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty notification read response.");
  }

  return payload.data;
}

export async function getWallet(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/wallets/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<WalletResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load wallet.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty wallet response.");
  }

  return payload.data;
}

export type CreateWalletPayload = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  state: string;
  lga: string;
  city: string;
  address: string;
};

export async function createWallet(accessToken: string, input?: CreateWalletPayload) {
  const response = await fetch(`${apiBaseUrl}/wallets/create`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(input ?? {
      firstName: "Assist",
      lastName: "Admin",
      dateOfBirth: "1990-01-01",
      state: "Lagos",
      lga: "Ikeja",
      city: "Ikeja",
      address: "1 Assist Way, Ikeja"
    })
  });

  const payload = (await response.json()) as ApiEnvelope<WalletResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create wallet.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty wallet response.");
  }

  return payload.data;
}

export async function depositToWallet(accessToken: string, amount: number) {
  const response = await fetch(`${apiBaseUrl}/wallets/me/deposit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount,
      idempotencyKey: `web-deposit-${Date.now()}`
    })
  });

  const payload = (await response.json()) as ApiEnvelope<WalletDepositResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to deposit funds.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty deposit response.");
  }

  return payload.data;
}

export async function withdrawFromWallet(accessToken: string, amount: number) {
  const response = await fetch(`${apiBaseUrl}/wallets/me/withdraw`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount,
      idempotencyKey: `web-withdraw-${Date.now()}`
    })
  });

  const payload = (await response.json()) as ApiEnvelope<WalletWithdrawResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to withdraw funds.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty withdrawal response.");
  }

  return payload.data;
}

export async function getWalletTransactions(accessToken: string, take = 10) {
  const response = await fetch(`${apiBaseUrl}/wallets/me/transactions?take=${take}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<WalletTransactionsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load wallet transactions.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty wallet transactions response.");
  }

  return payload.data;
}

export async function verifyIdentity(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/verifications/identity`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      nin: "12345678901",
      bvn: "10987654321",
      selfieReference: "mock-selfie-admin"
    })
  });

  const payload = (await response.json()) as ApiEnvelope<IdentityVerificationResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to verify identity.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty verification response.");
  }

  return payload.data;
}

export type CreateGroupPayload = {
  name: string;
  description: string;
  contributionAmount: number;
  contributionFrequency: ContributionFrequency;
  // Optional: omit when the admin hasn't fixed a member count yet.
  memberCap?: number;
  visibility: GroupVisibility;
  collectionMethod: CollectionMethod;
  adminFeeEnabled: boolean;
  adminFeeAmount: number;
  trustTier: GroupTrustTier;
  enforcementMode: EnforcementMode;
  payoutMethod: PayoutMethod;
  payoutOrderMethod: PayoutOrderMethod;
  cooperativeId?: string;
};

type CreateGroupResponse = {
  group: PublicGroup;
  nextStep: "INVITE_OR_START";
};

export async function createGroup(accessToken: string, body: CreateGroupPayload) {
  const response = await fetch(`${apiBaseUrl}/groups`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as ApiEnvelope<CreateGroupResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create group.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty group response.");
  }

  return payload.data;
}

export type CreateCooperativePayload = {
  name: string;
  description?: string;
  legalName: string;
  registrationNumber: string;
  tin: string;
  registrationCertificateReference: string;
};

export async function createCooperative(accessToken: string, payload: CreateCooperativePayload) {
  const response = await fetch(`${apiBaseUrl}/cooperatives`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const body = (await response.json()) as ApiEnvelope<CooperativeResponse>;

  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to create cooperative.");
  }

  if (!body.data) {
    throw new Error("The API returned an empty cooperative response.");
  }

  return body.data;
}

export async function listCooperatives(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativesListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load cooperatives.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperatives response.");
  }

  return payload.data;
}

export async function getCooperativeDetail(accessToken: string, cooperativeId: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeDetailResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load cooperative.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperative detail response.");
  }

  return payload.data;
}

export async function addCooperativeMember(accessToken: string, cooperativeId: string, email: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/members`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeMemberAddResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to add cooperative member.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperative member response.");
  }

  return payload.data;
}

export type BulkCooperativeMemberEntry = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
};

export async function bulkAddCooperativeMembers(
  accessToken: string,
  cooperativeId: string,
  members: BulkCooperativeMemberEntry[]
) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/members/bulk`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ members })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeBulkAddMembersResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to bulk-add cooperative members.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty bulk-add response.");
  }

  return payload.data;
}

export async function inviteCooperativeMember(
  accessToken: string,
  cooperativeId: string,
  email: string,
  message?: string
) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/invitations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, message })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeInvitationCreateResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to send cooperative invitation.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty invitation response.");
  }

  return payload.data;
}

export async function getCooperativeAuditLogs(accessToken: string, cooperativeId: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/audit-logs`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeAuditLogsResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load cooperative audit logs.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperative audit logs response.");
  }

  return payload.data;
}

export async function promoteCooperativeMember(accessToken: string, cooperativeId: string, memberId: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/members/${memberId}/promote`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeMemberPromoteResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to promote member.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty promote response.");
  }

  return payload.data;
}

export async function proposeCooperativeDemotion(
  accessToken: string,
  cooperativeId: string,
  targetMemberId: string,
  reason: string
) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/governance/demote`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ targetMemberId, reason })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeProposalCreateResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to propose admin demotion.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty proposal response.");
  }

  return payload.data;
}

export async function proposeCooperativeRemoval(
  accessToken: string,
  cooperativeId: string,
  targetMemberId: string,
  reason: string
) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/governance/remove`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ targetMemberId, reason })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeProposalCreateResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to propose member removal.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty proposal response.");
  }

  return payload.data;
}

export async function listCooperativeProposals(accessToken: string, cooperativeId: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/${cooperativeId}/governance/proposals`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeProposalsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load cooperative governance proposals.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty proposals response.");
  }

  return payload.data;
}

export async function castCooperativeProposalVote(accessToken: string, proposalId: string, vote: "APPROVE" | "REJECT") {
  const response = await fetch(`${apiBaseUrl}/cooperatives/proposals/${proposalId}/vote`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ vote })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeProposalVoteResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to cast vote.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty vote response.");
  }

  return payload.data;
}

export async function listAllCooperativesForOversight(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/admin/cooperatives`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativesOversightListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load cooperative oversight list.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperative oversight response.");
  }

  return payload.data;
}

export async function listMyCooperativeInvitations(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/invitations/mine`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeMyInvitationsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load your cooperative invitations.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cooperative invitations response.");
  }

  return payload.data;
}

export async function respondToCooperativeInvitation(
  accessToken: string,
  invitationId: string,
  status: "ACCEPTED" | "DECLINED"
) {
  const response = await fetch(`${apiBaseUrl}/cooperatives/invitations/${invitationId}/respond`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ status })
  });

  const payload = (await response.json()) as ApiEnvelope<CooperativeInvitationRespondResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to respond to cooperative invitation.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty invitation response.");
  }

  return payload.data;
}

export type CreateReportPayload = {
  category: ReportCategory;
  targetType?: string;
  targetId?: string;
  description: string;
};

export async function createReport(accessToken: string, body: CreateReportPayload) {
  const response = await fetch(`${apiBaseUrl}/reports`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const payload = (await response.json()) as ApiEnvelope<ReportCreateResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to file report.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty report response.");
  }

  return payload.data;
}

export async function listMyReports(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/reports/mine`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<ReportsMineListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load your reports.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty reports response.");
  }

  return payload.data;
}

export async function listAdminReports(accessToken: string, filters: { status?: string; category?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.category) {
    params.set("category", filters.category);
  }

  const response = await fetch(`${apiBaseUrl}/admin/reports?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<AdminReportsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load the admin reports queue.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty admin reports response.");
  }

  return payload.data;
}

export async function assignReport(accessToken: string, reportId: string) {
  const response = await fetch(`${apiBaseUrl}/admin/reports/${reportId}/assign`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<ReportActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to assign report.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty report response.");
  }

  return payload.data;
}

export async function resolveReport(
  accessToken: string,
  reportId: string,
  status: "RESOLVED" | "DISMISSED",
  resolutionNotes: string
) {
  const response = await fetch(`${apiBaseUrl}/admin/reports/${reportId}/resolve`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ status, resolutionNotes })
  });

  const payload = (await response.json()) as ApiEnvelope<ReportActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to resolve report.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty report response.");
  }

  return payload.data;
}

export type CreateP2PAgreementPayload = {
  agreementType?: P2PAgreementType;
  borrowerEmail?: string;
  borrowerName?: string;
  /** Per-period amount for scheduled types; the whole sum for one-off types. */
  principalAmount: number;
  interestEnabled?: boolean;
  interestAmount?: number;
  subjectReference?: string;
  depositAmount?: number;
  scheduleFrequency?: P2PScheduleFrequency;
  periodCount?: number;
  startAt?: string;
  purpose?: string;
  governingLawCountry?: string;
  agreementDocumentBody?: string;
  /** Omitted for scheduled types — the API derives it from the last period. */
  dueAt?: string;
  borrowerPhone?: string;
  borrowerWhatsappOptIn?: boolean;
};

export async function proposeP2PAgreement(accessToken: string, payload: CreateP2PAgreementPayload) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const body = (await response.json()) as ApiEnvelope<P2PAgreementCreateResponse>;

  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to propose loan agreement.");
  }

  if (!body.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return body.data;
}

export async function listMyP2PAgreements(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/mine`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementsMineListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load loan agreements.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreements response.");
  }

  return payload.data;
}

export async function getP2PAgreementDetail(accessToken: string, agreementId: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/${agreementId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementDetailResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load loan agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement detail response.");
  }

  return payload.data;
}

export async function respondToP2PAgreement(accessToken: string, agreementId: string, status: "ACCEPTED" | "DECLINED") {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/${agreementId}/respond`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ status })
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to respond to loan agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function cancelP2PAgreement(accessToken: string, agreementId: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/${agreementId}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to cancel loan agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export type MakeP2PPaymentInput = {
  amount: number;
  method?: P2PPaymentMethod;
  payerReference?: string;
  paidAt?: string;
};

/** The repay response carries the payment (for a receipt) plus, for a reported
 *  off-platform payment, the share token the payer sends to the payee. */
export type MakeP2PPaymentResult = P2PAgreementActionResponse & {
  repayment?: P2PRepaymentSummary;
  shareToken?: string | null;
};

export async function repayP2PAgreement(
  accessToken: string,
  agreementId: string,
  input: number | MakeP2PPaymentInput
) {
  const payload: MakeP2PPaymentInput = typeof input === "number" ? { amount: input } : input;
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/${agreementId}/repay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ...payload, idempotencyKey: `web-p2p-repay-${Date.now()}` })
  });

  const body = (await response.json()) as ApiEnvelope<MakeP2PPaymentResult>;

  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to make payment.");
  }

  if (!body.data) {
    throw new Error("The API returned an empty payment response.");
  }

  return body.data;
}

export async function confirmP2PRepayment(accessToken: string, repaymentId: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/repayments/${repaymentId}/confirm`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const body = (await response.json()) as ApiEnvelope<MakeP2PPaymentResult>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to confirm payment.");
  }
  return body.data;
}

export async function disputeP2PRepayment(accessToken: string, repaymentId: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/repayments/${repaymentId}/dispute`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const body = (await response.json()) as ApiEnvelope<MakeP2PPaymentResult>;
  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to dispute payment.");
  }
  return body.data;
}

export async function evaluateP2PAgreement(accessToken: string, agreementId: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/${agreementId}/evaluate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to evaluate loan agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function listAllP2PAgreementsForOversight(accessToken: string, status?: string) {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }

  const response = await fetch(`${apiBaseUrl}/admin/p2p-agreements?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PAgreementsOversightListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load the P2P agreements oversight list.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty P2P oversight response.");
  }

  return payload.data;
}

export async function sendP2PDueReminders(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/admin/p2p-agreements/send-due-reminders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<P2PSendDueRemindersResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to send due reminders.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty reminders response.");
  }

  return payload.data;
}

export async function lookupTradeCreditBuyer(accessToken: string, email: string) {
  const response = await fetch(`${apiBaseUrl}/trade-credit/buyer-lookup?email=${encodeURIComponent(email)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditBuyerLookupResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to look up buyer.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty buyer lookup response.");
  }

  return payload.data;
}

export async function lookupP2PBorrower(accessToken: string, email: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/lookup-borrower?email=${encodeURIComponent(email)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<Record<string, unknown>>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to look up borrower.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty borrower lookup response.");
  }

  return payload.data;
}

export async function lookupP2PBorrowerByType(accessToken: string, email: string, type: string) {
  const response = await fetch(`${apiBaseUrl}/p2p-agreements/lookup-borrower-by-type?email=${encodeURIComponent(email)}&type=${encodeURIComponent(type)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<any>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to look up borrower.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty borrower lookup response.");
  }

  return payload.data;
}

export type CreateTradeCreditAgreementPayload = {
  buyerEmail?: string;
  buyerName?: string;
  goodsDescription: string;
  agreementType?: "GOODS" | "SERVICE";
  slaSummary?: string;
  governingLawCountry?: string;
  agreementDocumentBody?: string;
  invoiceDocumentId?: string;
  creditAmount: number;
  dueAt: string;
  buyerPhone?: string;
  buyerWhatsappOptIn?: boolean;
};

export async function proposeTradeCreditAgreement(accessToken: string, payload: CreateTradeCreditAgreementPayload) {
  const response = await fetch(`${apiBaseUrl}/trade-credit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const body = (await response.json()) as ApiEnvelope<TradeCreditAgreementCreateResponse>;

  if (!response.ok || body.error) {
    throw new Error(body.error?.message ?? "Unable to propose trade credit agreement.");
  }

  if (!body.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return body.data;
}

export async function listMyTradeCreditAgreements(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/trade-credit/mine`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementsMineListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load trade credit agreements.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreements response.");
  }

  return payload.data;
}

export async function respondToTradeCreditAgreement(accessToken: string, agreementId: string, status: "ACCEPTED" | "DECLINED") {
  const response = await fetch(`${apiBaseUrl}/trade-credit/${agreementId}/respond`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ status })
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to respond to trade credit agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function cancelTradeCreditAgreement(accessToken: string, agreementId: string) {
  const response = await fetch(`${apiBaseUrl}/trade-credit/${agreementId}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to cancel trade credit agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function repayTradeCreditAgreement(accessToken: string, agreementId: string, amount: number) {
  const response = await fetch(`${apiBaseUrl}/trade-credit/${agreementId}/repay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ amount, idempotencyKey: `web-tc-repay-${Date.now()}` })
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to make repayment.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function evaluateTradeCreditAgreement(accessToken: string, agreementId: string) {
  const response = await fetch(`${apiBaseUrl}/trade-credit/${agreementId}/evaluate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementActionResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to evaluate trade credit agreement.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty agreement response.");
  }

  return payload.data;
}

export async function listAllTradeCreditAgreementsForOversight(accessToken: string, status?: string) {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }

  const response = await fetch(`${apiBaseUrl}/admin/trade-credit?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditAgreementsOversightListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load the trade credit oversight list.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty trade credit oversight response.");
  }

  return payload.data;
}

export async function sendTradeCreditDueReminders(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/admin/trade-credit/send-due-reminders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<TradeCreditSendDueRemindersResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to send due reminders.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty reminders response.");
  }

  return payload.data;
}

export async function listGroups(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/groups`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<GroupsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load groups.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty groups response.");
  }

  return payload.data;
}

export async function getGroupDetail(accessToken: string, groupId: string) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<GroupDetailResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load group.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty group detail response.");
  }

  return payload.data;
}

export async function startGroup(accessToken: string, groupId: string, payoutOrder?: string[]) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/start`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payoutOrder ? { payoutOrder } : {})
  });

  const payload = (await response.json()) as ApiEnvelope<GroupStartResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to start group.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty group start response.");
  }

  return payload.data;
}

export async function inviteGroupMember(accessToken: string, groupId: string, email: string) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/invitations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      message: "Join this Assist contribution group."
    })
  });

  const payload = (await response.json()) as ApiEnvelope<GroupInvitationResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to invite member.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty invitation response.");
  }

  return payload.data;
}

export async function reviewJoinRequest(
  accessToken: string,
  groupId: string,
  requestId: string,
  status: "APPROVED" | "DECLINED"
) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/join-requests/${requestId}/review`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ status })
  });

  const payload = (await response.json()) as ApiEnvelope<GroupJoinRequestReviewResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to review join request.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty join request response.");
  }

  return payload.data;
}

export async function recordCommunityTrustSignal(
  accessToken: string,
  groupId: string,
  targetUserId: string,
  signalType: CommunitySignalType
) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/members/${targetUserId}/community-trust-signals`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      signalType,
      message: signalType === "ENDORSEMENT" ? "Trusted peer signal from admin workspace." : "Peer concern from admin workspace."
    })
  });

  const payload = (await response.json()) as ApiEnvelope<CommunityTrustSignalResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to record community trust signal.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty community trust signal response.");
  }

  return payload.data;
}

export async function listGroupCycles(accessToken: string, groupId: string) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/cycles`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CyclesListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load contribution cycles.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cycles response.");
  }

  return payload.data;
}

export async function payContribution(accessToken: string, cycleId: string) {
  const response = await fetch(`${apiBaseUrl}/cycles/${cycleId}/contributions/pay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      idempotencyKey: `web-pay-${cycleId}-${Date.now()}`
    })
  });

  const payload = (await response.json()) as ApiEnvelope<ContributionPaymentResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to pay contribution.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty payment response.");
  }

  return payload.data;
}

export async function evaluateCycle(accessToken: string, cycleId: string) {
  const response = await fetch(`${apiBaseUrl}/cycles/${cycleId}/evaluate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CycleEvaluationResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to evaluate contribution cycle.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty cycle evaluation response.");
  }

  return payload.data;
}

export async function processPayout(accessToken: string, cycleId: string) {
  const response = await fetch(`${apiBaseUrl}/cycles/${cycleId}/payouts/process`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      idempotencyKey: `web-payout-${cycleId}-${Date.now()}`
    })
  });

  const payload = (await response.json()) as ApiEnvelope<PayoutProcessResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to process payout.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty payout response.");
  }

  return payload.data;
}

export async function getMyAssistScore(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/users/me/assist-score`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<AssistScoreResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load Trust Profile.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty Trust Profile response.");
  }

  return payload.data;
}

export async function searchTrustProfiles(accessToken: string, query: string) {
  const response = await fetch(`${apiBaseUrl}/trust/search?q=${encodeURIComponent(query)}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const payload = (await response.json()) as ApiEnvelope<TrustSearchResponse>;
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to search Trust Profiles.");
  }
  return payload.data ?? { results: [] };
}

export async function getPublicTrustProfile(accessToken: string | undefined, handle: string) {
  const headers: HeadersInit = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const response = await fetch(`${apiBaseUrl}/trust/profile/${encodeURIComponent(handle)}`, {
    headers
  });
  const payload = (await response.json()) as ApiEnvelope<PublicTrustProfileResponse>;
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load this Trust Profile.");
  }
  if (!payload.data) {
    throw new Error("The API returned an empty Trust Profile response.");
  }
  return payload.data;
}

export async function listGovernanceProposals(accessToken: string, groupId: string) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/governance/proposals`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<GovernanceProposalsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load governance proposals.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty governance proposals response.");
  }

  return payload.data;
}

export async function createMemberExitProposal(
  accessToken: string,
  groupId: string,
  targetUserId: string,
  reason: string
) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/governance/member-exit-proposals`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ targetUserId, reason })
  });

  const payload = (await response.json()) as ApiEnvelope<GovernanceProposalResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create exceptional exit proposal.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty exceptional exit proposal response.");
  }

  return payload.data;
}

export async function createGovernanceProposal(accessToken: string, groupId: string, proposedOrder: string[]) {
  const response = await fetch(`${apiBaseUrl}/groups/${groupId}/governance/proposals`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ proposedOrder })
  });

  const payload = (await response.json()) as ApiEnvelope<GovernanceProposalResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to create governance proposal.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty governance proposal response.");
  }

  return payload.data;
}

export async function castGovernanceVote(accessToken: string, proposalId: string, vote: "APPROVE" | "REJECT") {
  const response = await fetch(`${apiBaseUrl}/governance/proposals/${proposalId}/votes`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ vote })
  });

  const payload = (await response.json()) as ApiEnvelope<GovernanceProposalResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to cast governance vote.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty governance vote response.");
  }

  return payload.data;
}

export async function extendGovernanceVoting(accessToken: string, proposalId: string) {
  const response = await fetch(`${apiBaseUrl}/governance/proposals/${proposalId}/extend`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<GovernanceProposalResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to extend governance voting.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty governance extend response.");
  }

  return payload.data;
}

export async function getUserAssistScore(accessToken: string, userId: string) {
  const response = await fetch(`${apiBaseUrl}/admin/users/${userId}/assist-score`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<AssistScoreResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load member Trust Profile.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty member Trust Profile response.");
  }

  return payload.data;
}

export async function listDocuments(
  accessToken: string,
  filters: { kind?: "INVOICE" | "RECEIPT"; q?: string } = {}
) {
  const params = new URLSearchParams();
  if (filters.kind) {
    params.set("kind", filters.kind);
  }
  if (filters.q) {
    params.set("q", filters.q);
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${apiBaseUrl}/documents${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<DocumentsListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load sent documents.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty documents response.");
  }

  return payload.data;
}

export async function listCustomers(accessToken: string, q?: string) {
  const params = new URLSearchParams();
  if (q?.trim()) {
    params.set("q", q.trim());
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${apiBaseUrl}/customers${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<CustomersListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load customers.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty customers response.");
  }

  return payload.data;
}

export async function listBusinessCatalog(accessToken: string, q?: string) {
  const params = new URLSearchParams();
  if (q?.trim()) {
    params.set("q", q.trim());
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${apiBaseUrl}/business-catalog${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json()) as ApiEnvelope<BusinessCatalogListResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to load product catalog.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty catalog response.");
  }

  return payload.data;
}

export async function getBusinessProfile(accessToken: string) {
  const response = await fetch(`${apiBaseUrl}/business-profile/me`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const payload = (await response.json()) as ApiEnvelope<BusinessProfileResponse>;
  if (!response.ok || payload.error || !payload.data) {
    throw new Error(payload.error?.message ?? "Unable to load business profile.");
  }
  return payload.data;
}

export async function updateBusinessProfile(
  accessToken: string,
  input: { businessName?: string; cacNumber?: string; address?: string; logo?: string }
) {
  const response = await fetch(`${apiBaseUrl}/business-profile/me`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  const payload = (await response.json()) as ApiEnvelope<BusinessProfileResponse>;
  if (!response.ok || payload.error || !payload.data) {
    throw new Error(payload.error?.message ?? "Unable to update business profile.");
  }
  return payload.data;
}

export async function importBusinessCatalog(accessToken: string, csv: string) {
  const response = await fetch(`${apiBaseUrl}/business-catalog/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ csv })
  });
  const payload = (await response.json()) as ApiEnvelope<CatalogImportResponse>;
  if (!response.ok || payload.error || !payload.data) {
    throw new Error(payload.error?.message ?? "Unable to import products.");
  }
  return payload.data;
}

export async function recordDocument(
  accessToken: string,
  input: {
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    items?: Array<{ description: string; quantity?: string; unitCost?: string }>;
    totalSold: number;
    amountPaid?: number;
    channel?: "PDF" | "WHATSAPP";
    fromScan?: boolean;
  }
) {
  const response = await fetch(`${apiBaseUrl}/documents`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(input)
  });

  const payload = (await response.json()) as ApiEnvelope<RecordDocumentResponse>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Unable to record the document.");
  }

  if (!payload.data) {
    throw new Error("The API returned an empty document response.");
  }

  return payload.data;
}

// ----- Multi-branch business (branches, staff, reports) -----

export type BusinessBranch = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  phone: string | null;
  isPrimary: boolean;
  isActive: boolean;
  creditLimit: number | null;
  createdAt: string;
};

export type BusinessStaffMember = {
  id: string;
  userId: string;
  name: string;
  loginId: string;
  contactPhone: string | null;
  role: "MANAGER" | "CASHIER";
  isActive: boolean;
  branchId: string;
  branchName: string;
  createdAt: string;
};

export type BranchReport = {
  branchId: string;
  branchName: string;
  isPrimary: boolean;
  customers: number;
  staff: number;
  salesTotal: number;
  invoicesOutstanding: number;
  creditIssuedCount: number;
  creditIssuedAmount: number;
  creditOutstanding: number;
  creditOverdue: number;
};

export type BusinessReport = {
  scope: "OWNER" | "STAFF";
  branches: BranchReport[];
  totals: Omit<BranchReport, "branchId" | "branchName" | "isPrimary">;
};

async function businessRequest<T>(
  accessToken: string,
  path: string,
  init?: { method?: string; body?: unknown }
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {})
    },
    body: init?.body ? JSON.stringify(init.body) : undefined
  });
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "Request failed.");
  }
  if (!payload.data) {
    throw new Error("The API returned an empty response.");
  }
  return payload.data;
}

export async function getBusinessReport(accessToken: string) {
  return businessRequest<BusinessReport>(accessToken, "/business/reports");
}

export type BusinessActivityEvent = {
  id: string;
  action: string;
  label: string;
  actorName: string;
  branchName: string | null;
  createdAt: string;
};

export async function getBusinessActivity(accessToken: string) {
  return businessRequest<{ events: BusinessActivityEvent[] }>(accessToken, "/business/activity");
}

export async function listBranches(accessToken: string) {
  return businessRequest<{ branches: BusinessBranch[]; canManage: boolean }>(accessToken, "/business/branches");
}

export type BranchInput = { name: string; code?: string; address?: string; phone?: string; creditLimit?: number | null };

export async function createBranch(accessToken: string, body: BranchInput) {
  return businessRequest<{ branch: BusinessBranch }>(accessToken, "/business/branches", { method: "POST", body });
}

export async function updateBranch(accessToken: string, branchId: string, body: BranchInput) {
  return businessRequest<{ branch: BusinessBranch }>(accessToken, `/business/branches/${branchId}`, {
    method: "PUT",
    body
  });
}

export async function listBusinessStaff(accessToken: string) {
  return businessRequest<{ staff: BusinessStaffMember[] }>(accessToken, "/business/staff");
}

export async function createBusinessStaff(
  accessToken: string,
  body: {
    firstName: string;
    lastName: string;
    password: string;
    branchId: string;
    role?: "MANAGER" | "CASHIER";
    contactPhone?: string;
  }
) {
  return businessRequest<{ staff: BusinessStaffMember; loginId: string }>(accessToken, "/business/staff", {
    method: "POST",
    body
  });
}

export async function setBusinessStaffActive(accessToken: string, staffId: string, isActive: boolean) {
  return businessRequest<{ staff: BusinessStaffMember }>(accessToken, `/business/staff/${staffId}/active`, {
    method: "PATCH",
    body: { isActive }
  });
}

export type PendingApprovalAgreement = {
  id: string;
  branchId: string | null;
  creditAmount: number;
  goodsDescription: string;
  buyerName: string;
  dueAt: string;
};

export async function listCreditApprovals(accessToken: string) {
  return businessRequest<{ agreements: PendingApprovalAgreement[] }>(accessToken, "/trade-credit/pending-approvals");
}

export async function approveCredit(accessToken: string, agreementId: string) {
  return businessRequest<unknown>(accessToken, `/trade-credit/${agreementId}/approve`, { method: "POST", body: {} });
}

export async function rejectCredit(accessToken: string, agreementId: string) {
  return businessRequest<unknown>(accessToken, `/trade-credit/${agreementId}/reject-approval`, {
    method: "POST",
    body: {}
  });
}
