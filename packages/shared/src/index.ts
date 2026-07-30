export type UserRole =
  | "INDIVIDUAL_USER"
  | "GROUP_ADMIN"
  | "BUSINESS_STAFF"
  | "COOPERATIVE_ADMIN"
  | "PLATFORM_ADMIN";

export type VerificationLevel = "LEVEL_0" | "LEVEL_1" | "LEVEL_2" | "LEVEL_3";

export type GroupTrustTier = "STANDARD" | "ENHANCED" | "PREMIUM_TRUST";

export type EnforcementMode = "LENIENT" | "STANDARD" | "STRICT";

export type ContributionFrequency = "DAILY" | "WEEKLY" | "MONTHLY";

export type GroupVisibility = "PUBLIC" | "PRIVATE";

export type CollectionMethod = "WALLET" | "BANK_TRANSFER";

export type PayoutMethod = "ROTATIONAL" | "SAVINGS" | "CONTRIBUTION_ONLY";

export type PayoutOrderMethod = "FIXED_ORDER" | "RANDOM_DRAW" | "ADMIN_ASSIGNED" | "VOTING_BASED";

export type AdminFeeMode = "TOP_UP" | "DEDUCT_FROM_PAYOUT";

export type GroupStatus = "DRAFT" | "OPEN" | "ACTIVE" | "COMPLETED" | "CANCELLED";

export type GroupMemberRole = "ADMIN" | "MEMBER";

export type GroupMemberStatus = "ACTIVE" | "REMOVED" | "EXITED";

export type GroupInvitationStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

export type GroupJoinRequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "CANCELLED";

export type CycleState =
  | "COLLECTING"
  | "GRACE"
  | "READY_TO_PAY"
  | "PAYOUT_PENDING"
  | "PAID"
  | "NEEDS_ATTENTION"
  | "MEMBER_EXIT_REVIEW";

export type ContributionPaymentStatus = "PENDING" | "PAID" | "FAILED";

export type PayoutStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

export type AtsConfidence = "LOW" | "MEDIUM" | "HIGH";

export type AtsEventType =
  | "ON_TIME_PAYMENT"
  | "PAID_DURING_GRACE"
  | "DEFAULT"
  | "RECOVERY"
  | "COMMUNITY_ENDORSEMENT"
  | "COMMUNITY_CONCERN"
  | "DEAL_COMPLETED";

export type CommunitySignalType = "ENDORSEMENT" | "CONCERN";

// Plain-English label for a trust-score event — shown in the "what changed
// your score" feed. Kept simple so anyone can understand it at a glance.
export function atsEventLabel(eventType: AtsEventType): string {
  switch (eventType) {
    case "ON_TIME_PAYMENT":
      return "Paid on time";
    case "PAID_DURING_GRACE":
      return "Paid a little late";
    case "DEFAULT":
      return "Missed a payment";
    case "RECOVERY":
      return "Paid back after missing";
    case "COMMUNITY_ENDORSEMENT":
      return "Someone vouched for you";
    case "COMMUNITY_CONCERN":
      return "A concern was raised";
    case "DEAL_COMPLETED":
      return "Completed a deal you provided";
    default:
      return String(eventType).replace(/_/g, " ").toLowerCase();
  }
}

// The points an event contributes under Trust Score v2. Positive behaviours are
// re-weighted by type (so the feed matches the score even for events stored
// before the v2 change); penalties keep their stored, enforcement-based value.
export function atsEventPoints(eventType: AtsEventType, storedPoints: number): number {
  switch (eventType) {
    case "ON_TIME_PAYMENT":
      return 12;
    case "PAID_DURING_GRACE":
      return 4;
    case "RECOVERY":
      return 8;
    case "COMMUNITY_ENDORSEMENT":
      return 12;
    case "COMMUNITY_CONCERN":
      return -30;
    case "DEAL_COMPLETED":
      return 25;
    default:
      return storedPoints;
  }
}

export type NotificationType = "SYSTEM" | "GROUP" | "CONTRIBUTION" | "PAYOUT" | "ATS" | "GOVERNANCE";

export const notificationTypes = ["SYSTEM", "GROUP", "CONTRIBUTION", "PAYOUT", "ATS", "GOVERNANCE"] as const;

export type NotificationChannel = "IN_APP" | "EMAIL" | "SMS" | "PUSH";

export const notificationChannels = ["IN_APP", "EMAIL", "SMS", "PUSH"] as const;

export type NotificationDeliveryStatus = "QUEUED" | "SKIPPED" | "SENT" | "FAILED";

export const notificationDeliveryStatuses = ["QUEUED", "SKIPPED", "SENT", "FAILED"] as const;

export type NotificationTemplateVersionStatus = "DRAFT" | "APPROVED";

export const notificationTemplateVersionStatuses = ["DRAFT", "APPROVED"] as const;

export type NotificationTemplateKey =
  | "COMMUNITY_CONCERN_RECORDED"
  | "COMMUNITY_ENDORSEMENT_RECEIVED"
  | "CONTRIBUTION_DEFAULT_RECORDED"
  | "CONTRIBUTION_GRACE_STARTED"
  | "CONTRIBUTION_PAID"
  | "GROUP_STARTED"
  | "PAYOUT_COMPLETED"
  | "RECOVERY_PAYMENT_RECORDED";

export const notificationTemplateKeys = [
  "COMMUNITY_CONCERN_RECORDED",
  "COMMUNITY_ENDORSEMENT_RECEIVED",
  "CONTRIBUTION_DEFAULT_RECORDED",
  "CONTRIBUTION_GRACE_STARTED",
  "CONTRIBUTION_PAID",
  "GROUP_STARTED",
  "PAYOUT_COMPLETED",
  "RECOVERY_PAYMENT_RECORDED"
] as const;

export type AuditAction =
  | "USER_REGISTERED"
  | "USER_LOGIN"
  | "TOKEN_REFRESHED"
  | "EMAIL_VERIFIED"
  | "PHONE_VERIFIED"
  | "PASSWORD_RESET_REQUESTED"
  | "PASSWORD_RESET_COMPLETED"
  | "WALLET_CREATED"
  | "IDENTITY_VERIFIED"
  | "GROUP_CREATED"
  | "GROUP_STARTED"
  | "CONTRIBUTION_PAID"
  | "CYCLE_EVALUATED"
  | "CYCLE_ROLLED_OVER"
  | "DEFAULT_RECORDED"
  | "RECOVERY_RECORDED"
  | "PAYOUT_PROCESSED"
  | "COMMUNITY_SIGNAL_RECORDED"
  | "NOTIFICATION_TEMPLATE_PREVIEWED"
  | "NOTIFICATION_TEMPLATE_TEST_SENT"
  | "NOTIFICATION_TEMPLATE_DRAFT_CREATED"
  | "NOTIFICATION_TEMPLATE_APPROVED"
  | "NOTIFICATION_TEMPLATE_ROLLBACK_DRAFT_CREATED";

export const auditActions = [
  "USER_REGISTERED",
  "USER_LOGIN",
  "TOKEN_REFRESHED",
  "EMAIL_VERIFIED",
  "PHONE_VERIFIED",
  "WALLET_CREATED",
  "IDENTITY_VERIFIED",
  "GROUP_CREATED",
  "GROUP_STARTED",
  "CONTRIBUTION_PAID",
  "CYCLE_EVALUATED",
  "CYCLE_ROLLED_OVER",
  "DEFAULT_RECORDED",
  "RECOVERY_RECORDED",
  "PAYOUT_PROCESSED",
  "COMMUNITY_SIGNAL_RECORDED",
  "NOTIFICATION_TEMPLATE_PREVIEWED",
  "NOTIFICATION_TEMPLATE_TEST_SENT",
  "NOTIFICATION_TEMPLATE_DRAFT_CREATED",
  "NOTIFICATION_TEMPLATE_APPROVED",
  "NOTIFICATION_TEMPLATE_ROLLBACK_DRAFT_CREATED"
] as const;

export type ApiEnvelope<T> = {
  data: T | null;
  meta: Record<string, unknown>;
  error: null | {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
};

export type PublicUser = {
  id: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  verificationLevel: VerificationLevel;
  emailVerified: boolean;
  phoneVerified: boolean;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type LoginResponse = {
  user: PublicUser;
  tokens: AuthTokens;
};

export type RegisterResponse = {
  user: PublicUser;
  nextStep: "VERIFY_EMAIL_AND_PHONE";
  // Present only when delivery providers are mocked (dev/demo) — real codes
  // are otherwise sent to the user's email/phone.
  devVerification?: {
    emailCode?: string;
    phoneCode?: string;
  };
};

export type AuthVerificationResponse = {
  user: PublicUser;
  nextStep: "VERIFY_EMAIL" | "VERIFY_PHONE" | "CREATE_WALLET";
};

export type SessionUserResponse = {
  user: PublicUser;
};

export type PublicWallet = {
  id: string;
  provider: "MOCK" | "FINTAVA" | "LOMA";
  providerWalletReference: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  balance: number;
  currency: string;
};

export type WalletResponse = {
  wallet: PublicWallet | null;
  nextStep: "CREATE_WALLET" | "IDENTITY_VERIFICATION";
};

export type WalletTransactionType = "DEBIT" | "CREDIT";

export type WalletTransactionStatus = "PENDING" | "COMPLETED" | "FAILED";

export type WalletTransactionCategory =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "CONTRIBUTION"
  | "CONTRIBUTION_RECOVERY"
  | "CONTRIBUTION_PAYOUT"
  | "LENDING_DISBURSEMENT"
  | "LENDING_PAYBACK"
  // Payments on non-lending agreements (rent, installment, service, salary
  // advance) — the specific kind is in the transaction's label.
  | "AGREEMENT_PAYMENT"
  | "TRADE_CREDIT_PAYBACK"
  | "CREDIT"
  | "DEBIT";

export type PublicWalletTransaction = {
  id: string;
  type: WalletTransactionType;
  category: WalletTransactionCategory;
  label: string;
  amount: number;
  currency: string;
  status: WalletTransactionStatus;
  providerReference: string | null;
  createdAt: string;
};

export type WalletTransactionsListResponse = {
  transactions: PublicWalletTransaction[];
};

export type WalletDepositResponse = {
  wallet: PublicWallet;
  transaction: PublicWalletTransaction | null;
  nextStep: "WALLET_FUNDED";
};

export type WalletWithdrawResponse = {
  wallet: PublicWallet;
  transaction: PublicWalletTransaction | null;
  nextStep: "WALLET_WITHDRAWN";
};

export type IdentityVerificationResponse = {
  verification: {
    identityVerified: boolean;
    selfieReference: string | null;
  };
  storedSensitiveData: {
    nin: false;
    bvn: false;
  };
  nextStep: "JOIN_GROUPS";
};

export type PublicGroupMember = {
  id: string;
  userId: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  adminFeeMode: AdminFeeMode;
  joinedAt: string;
  name: string;
};

export type PublicGroupInvitation = {
  id: string;
  groupId: string;
  invitedUserId: string;
  invitedById: string;
  status: GroupInvitationStatus;
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  invitedUserName: string;
  invitedByName: string;
};

export type PublicGroupJoinRequest = {
  id: string;
  groupId: string;
  userId: string;
  status: GroupJoinRequestStatus;
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  userName: string;
};

export type PublicCommunityTrustSignal = {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  signalType: CommunitySignalType;
  message: string | null;
  createdAt: string;
  updatedAt: string;
  fromUserName: string;
  toUserName: string;
};

export type PublicGroup = {
  id: string;
  name: string;
  description: string | null;
  contributionAmount: number;
  contributionFrequency: ContributionFrequency;
  // null = no fixed cap: the admin keeps inviting while the group is OPEN, and
  // membership locks once the group starts (until the cycle completes).
  memberCap: number | null;
  memberCount: number;
  visibility: GroupVisibility;
  collectionMethod: CollectionMethod;
  adminFeeEnabled: boolean;
  adminFeeAmount: number;
  adminFeeMode: AdminFeeMode;
  trustTier: GroupTrustTier;
  enforcementMode: EnforcementMode;
  payoutMethod: PayoutMethod;
  payoutOrderMethod: PayoutOrderMethod;
  cooperativeId: string | null;
  status: GroupStatus;
  startedAt: string | null;
  createdAt: string;
};

export type CooperativeMemberRole = "ADMIN" | "MEMBER";

export type CooperativeStatus = "ACTIVE" | "ARCHIVED";

export type CooperativeVerificationStatus = "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";

export type CooperativeInvitationStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

export type PublicCooperativeMember = {
  id: string;
  userId: string;
  role: CooperativeMemberRole;
  status: "ACTIVE" | "REMOVED";
  joinedAt: string;
  name: string;
};

export type PublicCooperative = {
  id: string;
  name: string;
  description: string | null;
  status: CooperativeStatus;
  legalName: string;
  registrationNumber: string;
  tin: string;
  registrationCertificateReference: string;
  verificationStatus: CooperativeVerificationStatus;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdById: string;
  createdAt: string;
  memberCount: number;
  members: PublicCooperativeMember[];
};

export type CooperativeResponse = {
  cooperative: PublicCooperative;
  nextStep?: "PENDING_VERIFICATION";
};

export type CooperativesListResponse = {
  cooperatives: PublicCooperative[];
};

export type CooperativeGroupSummary = {
  id: string;
  name: string;
  status: GroupStatus;
  memberCount: number;
  memberCap: number;
  contributionAmount: number;
  contributionFrequency: ContributionFrequency;
};

export type CooperativePendingInvitationSummary = {
  id: string;
  invitedUserId: string;
  invitedUserName: string;
  invitedUserEmail: string;
  createdAt: string;
};

export type CooperativeFinancialSummary = {
  totalGroups: number;
  activeGroups: number;
  completedGroups: number;
  activeCycles: number;
  totalCollected: number;
  totalPaidOut: number;
};

export type CooperativeDetailResponse = {
  cooperative: PublicCooperative;
  currentUser: {
    isAdmin: boolean;
  };
  groups: CooperativeGroupSummary[];
  pendingInvitations: CooperativePendingInvitationSummary[];
  summary: CooperativeFinancialSummary;
};

export type CooperativeOversightEntry = {
  cooperative: PublicCooperative;
  summary: CooperativeFinancialSummary;
};

export type CooperativesOversightListResponse = {
  cooperatives: CooperativeOversightEntry[];
};

export type CooperativeMemberAddResponse = {
  member: PublicCooperativeMember;
  nextStep: "MEMBER_ADDED";
};

export type CooperativeMemberPromoteResponse = {
  member: PublicCooperativeMember;
  nextStep: "MEMBER_PROMOTED";
};

export type CooperativeProposalType = "ADMIN_DEMOTION" | "MEMBER_REMOVAL";

export type CooperativeProposalState = "OPEN" | "APPROVED" | "REJECTED" | "EXPIRED";

export type PublicCooperativeProposal = {
  id: string;
  cooperativeId: string;
  proposedById: string;
  targetMemberId: string;
  type: CooperativeProposalType;
  state: CooperativeProposalState;
  reason: string;
  quorumRequired: number;
  votingEndsAt: string;
  createdAt: string;
  resolvedAt: string | null;
  approveCount: number;
  rejectCount: number;
  votes: Array<{ userId: string; vote: "APPROVE" | "REJECT" }>;
};

export type CooperativeProposalCreateResponse = {
  proposal: PublicCooperativeProposal;
  nextStep: "VOTE_OPEN";
};

export type CooperativeProposalVoteResponse = {
  proposal: PublicCooperativeProposal;
  nextStep: "AWAIT_RESOLUTION" | "PROPOSAL_RESOLVED";
};

export type CooperativeProposalsListResponse = {
  proposals: PublicCooperativeProposal[];
};

export type PublicCooperativeInvitation = {
  id: string;
  cooperativeId: string;
  invitedUserId: string;
  invitedById: string;
  status: CooperativeInvitationStatus;
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
};

export type CooperativeInvitationCreateResponse = {
  invitation: PublicCooperativeInvitation;
  nextStep: "INVITATION_SENT";
};

export type CooperativeMyInvitation = PublicCooperativeInvitation & {
  cooperativeName: string;
};

export type CooperativeMyInvitationsListResponse = {
  invitations: CooperativeMyInvitation[];
};

export type CooperativeInvitationRespondResponse = {
  invitation: PublicCooperativeInvitation;
  nextStep: "JOINED_COOPERATIVE" | "INVITATION_DECLINED";
};

export type CooperativeBulkMemberResult = {
  email: string;
  status: "added" | "already_member" | "account_created_and_added" | "failed";
  temporaryPassword?: string;
  reason?: string;
};

export type CooperativeBulkAddMembersResponse = {
  results: CooperativeBulkMemberResult[];
};

export type CooperativeAuditLogEntry = {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  metadata: unknown;
  createdAt: string;
};

export type CooperativeAuditLogsResponse = {
  auditLogs: CooperativeAuditLogEntry[];
};

export type CooperativeVerificationResponse = {
  cooperative: PublicCooperative;
};

export type CooperativesPendingVerificationListResponse = {
  cooperatives: PublicCooperative[];
};

export type GroupDetailResponse = {
  group: PublicGroup;
  cycleSummary: {
    totalCycles: number;
    paidCycles: number;
    activeCycleNumber: number | null;
    activeCycleState: CycleState | null;
    totalCollected: number;
    totalPaidOut: number;
    lastPayoutCompletedAt: string | null;
    nextAction: "START_GROUP" | "COLLECT_CONTRIBUTIONS" | "PROCESS_PAYOUT" | "GROUP_COMPLETED";
  };
  requirements: {
    identityVerificationRequired: true;
    walletRequired: true;
    joinConsentRequired: true;
    debitMandateRequired: boolean;
  };
  currentUser: {
    isMember: boolean;
    hasConsented: boolean;
    canJoin: boolean;
  };
  members: PublicGroupMember[];
  invitations: PublicGroupInvitation[];
  joinRequests: PublicGroupJoinRequest[];
  communityTrustSignals: PublicCommunityTrustSignal[];
};

export type GroupsListResponse = {
  groups: PublicGroup[];
};

export type GroupJoinConsentResponse = {
  consent: {
    groupId: string;
    userId: string;
    adminFeeMode: AdminFeeMode;
    termsVersion: string;
    consentedAt: string;
  };
  nextStep: "JOIN_GROUP";
};

export type GroupJoinResponse = {
  membership: PublicGroupMember;
  nextStep: "VIEW_GROUP";
};

export type GroupStartResponse = {
  group: PublicGroup;
  nextStep: "CREATE_CONTRIBUTION_CYCLES";
};

export type GroupInvitationResponse = {
  invitation: PublicGroupInvitation;
  nextStep: "WAIT_FOR_MEMBER_RESPONSE";
};

export type GroupJoinRequestResponse = {
  joinRequest: PublicGroupJoinRequest;
  nextStep: "WAIT_FOR_ADMIN_REVIEW";
};

export type GroupJoinRequestReviewResponse = {
  joinRequest: PublicGroupJoinRequest;
  nextStep: "MEMBER_CAN_JOIN";
};

export type CommunityTrustSignalResponse = {
  signal: PublicCommunityTrustSignal;
  nextStep: "COMMUNITY_SIGNAL_RECORDED";
};

export type PublicNotification = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  deliveries: PublicNotificationDelivery[];
  readAt: string | null;
  createdAt: string;
};

export type PublicNotificationDelivery = {
  id: string;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  provider: string | null;
  providerRef: string | null;
  errorMessage: string | null;
  attemptedAt: string | null;
  createdAt: string;
};

export type NotificationsListResponse = {
  notifications: PublicNotification[];
  unreadCount: number;
};

export type NotificationReadResponse = {
  notification: PublicNotification;
};

export type PublicNotificationPreference = {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  pushEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NotificationPreferenceResponse = {
  preference: PublicNotificationPreference;
};

export type NotificationDeliveryProcessResponse = {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  reason?: "PROCESSOR_BUSY";
};

export type PublicNotificationDeliveryAttempt = PublicNotificationDelivery & {
  notification: {
    id: string;
    type: NotificationType;
    title: string;
    createdAt: string;
  };
  user: {
    id: string;
    email: string;
    name: string;
  };
};

export type NotificationDeliveryMetrics = {
  queued: number;
  skipped: number;
  sent: number;
  failed: number;
  total: number;
};

export type NotificationDeliveriesListResponse = {
  deliveries: PublicNotificationDeliveryAttempt[];
  metrics: NotificationDeliveryMetrics;
};

export type NotificationDeliveryRetryResponse = {
  delivery: PublicNotificationDeliveryAttempt;
};

export type NotificationTemplatePreviewResponse = {
  template: {
    key: NotificationTemplateKey;
    locale: string;
    channel: NotificationChannel;
    title: string;
    body: string;
  };
};

export type NotificationTemplateCatalogEntry = {
  key: NotificationTemplateKey;
  description: string;
  supportedChannels: NotificationChannel[];
  variables: Array<{
    key: string;
    example: string | number | boolean | null;
    required: boolean;
  }>;
  sampleVariables: Record<string, string | number | boolean | null>;
};

export type NotificationTemplateCatalogResponse = {
  defaultLocale: string;
  supportedLocales: string[];
  templates: NotificationTemplateCatalogEntry[];
};

export type PublicNotificationTemplateVersion = {
  id: string;
  templateKey: NotificationTemplateKey;
  locale: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  status: NotificationTemplateVersionStatus;
  version: number;
  createdById: string;
  approvedById: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NotificationTemplateVersionsResponse = {
  versions: PublicNotificationTemplateVersion[];
};

export type NotificationTemplateVersionResponse = {
  version: PublicNotificationTemplateVersion;
};

export type NotificationTemplateVersionDiffResponse = {
  source: PublicNotificationTemplateVersion;
  target: PublicNotificationTemplateVersion | null;
  changes: {
    titleChanged: boolean;
    bodyChanged: boolean;
    sourceTitle: string;
    targetTitle: string | null;
    sourceBody: string;
    targetBody: string | null;
  };
};

export type NotificationTemplateTestSendResponse = {
  notification: PublicNotification;
  preview: NotificationTemplatePreviewResponse["template"];
};

export type NotificationTemplateTestSendHistoryItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  templateKey: NotificationTemplateKey | null;
  templateLocale: string | null;
  deliveries: PublicNotificationDelivery[];
};

export type NotificationTemplateTestSendHistoryResponse = {
  notifications: PublicNotification[];
  history: NotificationTemplateTestSendHistoryItem[];
  exportColumns: string[];
};

export type PublicAuditLog = {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: AuditAction;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type AuditLogsListResponse = {
  auditLogs: PublicAuditLog[];
  exportColumns: string[];
};

export type PublicContributionPayment = {
  id: string;
  cycleId: string;
  groupId: string;
  userId: string;
  amount: number;
  lateFeeAmount: number;
  dueAt: string;
  paidAt: string | null;
  status: ContributionPaymentStatus;
  failureReason: string | null;
  memberName: string;
};

export type PublicPayout = {
  id: string;
  cycleId: string;
  groupId: string;
  recipientUserId: string;
  amount: number;
  platformFeeAmount: number;
  status: PayoutStatus;
  providerReference: string | null;
  initiatedAt: string;
  completedAt: string | null;
};

export type PublicContributionCycle = {
  id: string;
  groupId: string;
  cycleNumber: number;
  dueAt: string;
  graceEndsAt: string | null;
  recipientUserId: string;
  recipientName: string;
  state: CycleState;
  expectedTotal: number;
  collectedTotal: number;
  platformFeeAmount: number;
  adminFeeEnabled: boolean;
  adminFeeAmount: number;
  adminFeeTotalAmount: number;
  adminFeeMode: AdminFeeMode;
  payoutAmount: number;
  lateFeeTotalAmount: number;
  payments: PublicContributionPayment[];
  payout: PublicPayout | null;
};

export type CyclesListResponse = {
  cycles: PublicContributionCycle[];
};

export type CycleDetailResponse = {
  cycle: PublicContributionCycle;
};

export type ContributionPaymentResponse = {
  payment: PublicContributionPayment;
  cycle: PublicContributionCycle;
  nextStep: "WAIT_FOR_COLLECTION" | "PROCESS_PAYOUT";
};

export type PayoutProcessResponse = {
  payout: PublicPayout;
  cycle: PublicContributionCycle;
  nextCycle: PublicContributionCycle | null;
  nextStep: "NEXT_CYCLE_CREATED" | "GROUP_COMPLETED";
};

export type CycleEvaluationResponse = {
  cycle: PublicContributionCycle;
  recordedEvents: Array<{
    userId: string;
    eventType: AtsEventType;
    points: number;
  }>;
  nextStep: "WAIT_FOR_COLLECTION" | "WAIT_FOR_GRACE" | "REVIEW_DEFAULTS" | "PROCESS_PAYOUT";
};

export type PublicAssistScoreEvent = {
  id: string;
  eventType: AtsEventType;
  points: number;
  groupId: string | null;
  cycleId: string | null;
  createdAt: string;
};

// Trust Profile levels (renamed from the old BUILDING…GUARDIAN tiers). These are
// the plain-English "journey" stages a member climbs as their score grows.
export type TrustTierKey = "NEW" | "GROWING" | "ESTABLISHED" | "TRUSTED" | "PREMIER";

export type TrustTier = {
  key: TrustTierKey;
  name: string;
  min: number;
  max: number;
};

// Current Credit Commitments — a privacy-safe band describing how many active
// financial obligations a member is currently carrying (loans to repay, goods
// taken on credit, active contribution groups). Never exposes amounts, lenders,
// or balances — only the commitment level.
export type CreditCommitmentLevel = "MINIMAL" | "LOW" | "MODERATE" | "HIGH" | "VERY_HIGH";

export type CreditCommitments = {
  level: CreditCommitmentLevel;
  label: string;
  description: string;
  activeCount: number;
};

// Recommendations Engine — plain-English, dynamically generated verdicts about a
// Trust Profile. Assist informs, it never decides: these describe characteristics
// ("Suitable for moderate credit arrangements"), never Approved/Rejected.
export type TrustRecommendationTone = "positive" | "neutral" | "caution";

export type TrustRecommendation = {
  tone: TrustRecommendationTone;
  text: string;
};

// Improve My Trust — an actionable step the member can take to raise their score,
// each with why it matters, the reward, and a rough effort estimate.
export type TrustImprovement = {
  id: string;
  title: string;
  reason: string;
  points: number;
  effort: string;
};

export type TrustProfileKind = "INDIVIDUAL" | "BUSINESS";

// Financial Capacity band — derived from bank signals (Mono), never exposes income.
export type FinancialCapacityLevel = "VERY_LOW" | "LOW" | "MODERATE" | "HIGH" | "VERY_HIGH";

export type FinancialCapacity = {
  level: FinancialCapacityLevel;
  label: string;
  description: string;
};

// Standing Order status and detail — mandate authorization for auto-repayment.
export type StandingOrderStatus = "PENDING" | "ACTIVE" | "COMPLETED" | "FAILED" | "CANCELLED" | "NOT_ENABLED";

export type StandingOrderDetail = {
  id: string;
  agreementId: string;
  amount: number;
  frequency: string;
  status: StandingOrderStatus;
  authorizedAt: string | null;
};

// The public, privacy-safe Trust Profile others see — the shareable "financial
// passport". Never carries amounts, balances, lenders, or transaction history:
// trust indicators only.
export type PublicTrustProfile = {
  assistId: string;
  displayName: string;
  initials: string;
  kind: TrustProfileKind;
  verified: boolean;
  verificationLabel: string;
  memberSince: string;
  financialTrust: { score: number; tier: TrustTier };
  creditCommitments: CreditCommitments;
  recommendations: TrustRecommendation[];
  financialCapacity: FinancialCapacity;
  standingOrder: StandingOrderStatus;
};

export type PublicTrustProfileResponse = { profile: PublicTrustProfile };

// A privacy-safe search result card. Score/commitments come from the last
// persisted calculation (no per-result recompute), so they may read null for a
// brand-new profile that has never been calculated.
export type TrustSearchResult = {
  userId: string;
  assistId: string | null;
  displayName: string;
  initials: string;
  kind: TrustProfileKind;
  verified: boolean;
  financialTrust: { score: number | null; tierName: string | null };
  creditCommitments: { level: CreditCommitmentLevel; label: string } | null;
  memberSince: string;
};

export type TrustSearchResponse = { results: TrustSearchResult[] };

// Trust Profile score is a 0–1000 scale: base 300 + up to 700 earnable across
// five components, hard-floored at 250 (a default dents but never traps). Every
// transaction now scores both sides — the payer builds payment history, and the
// party who provided the money/goods/service earns for completing the deal.
export type AssistScoreResponse = {
  score: {
    userId: string;
    assistId: string;
    score: number;
    confidence: AtsConfidence;
    verificationLevel: VerificationLevel;
    calculatedAt: string;
    tier: TrustTier;
    nextTier: TrustTier | null;
    pointsToNextTier: number;
    creditCommitments: CreditCommitments;
    recommendations: TrustRecommendation[];
    improvements: TrustImprovement[];
    financialCapacity: FinancialCapacity;
    components: {
      identityWallet: number;
      contributionReliability: number;
      communityTrust: number;
      tenureDepth: number;
      financialStability: number;
    };
  };
  events: PublicAssistScoreEvent[];
};

export type GovernanceProposalType = "PAYOUT_ORDER_CHANGE" | "MEMBER_EXIT";

export type GovernanceProposalState = "OPEN" | "APPROVED" | "REJECTED" | "EXPIRED";

export type GovernanceVoteChoice = "APPROVE" | "REJECT";

export type PublicGovernanceVote = {
  userId: string;
  vote: GovernanceVoteChoice;
  createdAt: string;
};

export type PublicGovernanceProposal = {
  id: string;
  groupId: string;
  proposedById: string;
  type: GovernanceProposalType;
  state: GovernanceProposalState;
  proposedOrder: string[];
  targetUserId: string | null;
  targetUserName: string | null;
  reason: string | null;
  quorumRequired: number;
  votingStartsAt: string;
  votingEndsAt: string;
  extensionCount: number;
  createdAt: string;
  resolvedAt: string | null;
  tally: {
    approve: number;
    reject: number;
    totalVotes: number;
  };
  votes: PublicGovernanceVote[];
};

export type GovernanceProposalResponse = {
  proposal: PublicGovernanceProposal;
  nextStep?: "VOTE_OPEN" | "AWAIT_RESOLUTION" | "PROPOSAL_RESOLVED";
};

export type GovernanceProposalsListResponse = {
  proposals: PublicGovernanceProposal[];
};

export const verificationLevels: VerificationLevel[] = [
  "LEVEL_0",
  "LEVEL_1",
  "LEVEL_2",
  "LEVEL_3"
];

export const cycleStates: CycleState[] = [
  "COLLECTING",
  "GRACE",
  "READY_TO_PAY",
  "PAYOUT_PENDING",
  "PAID",
  "NEEDS_ATTENTION",
  "MEMBER_EXIT_REVIEW"
];

export type ReportCategory = "FRAUD" | "PAYMENT_DISPUTE" | "HARASSMENT" | "MISCONDUCT" | "OTHER";

export type ReportStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "DISMISSED";

export const reportCategories: ReportCategory[] = ["FRAUD", "PAYMENT_DISPUTE", "HARASSMENT", "MISCONDUCT", "OTHER"];

export type PublicReport = {
  id: string;
  reporterId: string;
  category: ReportCategory;
  targetType: string;
  targetId: string | null;
  description: string;
  status: ReportStatus;
  assignedToId: string | null;
  resolutionNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type AdminPublicReport = PublicReport & {
  reporterName: string;
  reporterEmail: string;
  assignedToName: string | null;
};

export type ReportCreateResponse = {
  report: PublicReport;
  nextStep: "REPORT_SUBMITTED";
};

export type ReportsMineListResponse = {
  reports: PublicReport[];
};

export type AdminReportsListResponse = {
  reports: AdminPublicReport[];
};

export type ReportActionResponse = {
  report: PublicReport;
};

export type P2PAgreementStatus = "PROPOSED" | "ACTIVE" | "DECLINED" | "CANCELLED" | "COMPLETED" | "DEFAULTED";

/**
 * Agreements span sectors, not just lending: trust is built by paying rent,
 * clearing installments and delivering contracted work too. Across every type,
 * `lenderId` is the party owed (landlord/seller/employer) and `borrowerId` the
 * party who owes (tenant/buyer/employee).
 */
export type P2PAgreementType = "LENDING" | "RENT" | "SERVICE" | "INSTALLMENT" | "SALARY_ADVANCE";

/** ANNUAL leads for rent: Nigerian rent is paid yearly and upfront. */
export type P2PScheduleFrequency = "ONE_OFF" | "MONTHLY" | "QUARTERLY" | "ANNUAL";

export type P2PScheduleStatus = "DUE" | "PAID" | "LATE" | "MISSED";

/** One dated obligation — year two of a tenancy, month three of an installment plan. */
export type P2PSchedulePeriod = {
  id: string;
  sequence: number;
  amountDue: number;
  amountPaid: number;
  outstanding: number;
  dueAt: string;
  periodStart: string;
  periodEnd: string;
  status: P2PScheduleStatus;
  paidAt: string | null;
  settledOnTime: boolean | null;
};

export type PublicP2PAgreement = {
  id: string;
  agreementType: P2PAgreementType;
  lenderId: string;
  borrowerId: string;
  /** Per-period amount for scheduled types; the whole sum for one-off types. */
  principalAmount: number;
  /** Lender opted in to charge interest (lending only). */
  interestEnabled: boolean;
  interestAmount: number;
  totalRepayable: number;
  repaidTotal: number;
  outstanding: number;
  /** Property address, goods, scope of work or role, depending on the type. */
  subjectReference: string | null;
  depositAmount: number | null;
  scheduleFrequency: P2PScheduleFrequency;
  periodCount: number;
  startAt: string | null;
  purpose: string | null;
  governingLawCountry: string;
  agreementDocumentTitle: string | null;
  agreementDocumentBody: string | null;
  agreementDocumentHash: string | null;
  agreementVersion: number;
  acceptedDocumentHash: string | null;
  acceptedAt: string | null;
  dueAt: string;
  status: P2PAgreementStatus;
  proposedAt: string;
  respondedAt: string | null;
  completedAt: string | null;
  defaultedAt: string | null;
  reminderSentAt: string | null;
  borrowerPhone: string | null;
  borrowerWhatsappOptIn: boolean;
  whatsappInviteSentAt: string | null;
  createdAt: string;
};

export type P2PSendDueRemindersResponse = {
  remindersSent: number;
};

export type P2PAgreementCreateResponse = {
  agreement: PublicP2PAgreement;
  nextStep: "AWAIT_BORROWER_RESPONSE";
};

export type P2PAgreementsMineListResponse = {
  agreements: PublicP2PAgreement[];
};

export type P2PPaymentMethod = "WALLET" | "BANK_TRANSFER" | "CASH" | "OTHER";

/**
 * WITNESSED — moved through Assist's ledger, so the receipt is real evidence.
 * PENDING — reported as paid outside Assist, awaiting the payee's confirmation;
 * settles and scores nothing until confirmed. CONFIRMED / DISPUTED — the payee's
 * verdict on a reported payment.
 */
export type P2PPaymentConfirmation = "WITNESSED" | "PENDING" | "CONFIRMED" | "DISPUTED";

export type P2PRepaymentSummary = {
  id: string;
  amount: number;
  method: P2PPaymentMethod;
  confirmation: P2PPaymentConfirmation;
  receiptNumber: string | null;
  payerReference: string | null;
  confirmedAt: string | null;
  disputedAt: string | null;
  paidAt: string;
};

/** Token-gated receipt an off-platform payee sees from the WhatsApp link. */
export type P2PPublicReceiptResponse = {
  receiptNumber: string | null;
  amount: number;
  method: P2PPaymentMethod;
  confirmation: P2PPaymentConfirmation;
  paidAt: string;
  payerReference: string | null;
  payerName: string;
  payeeName: string;
  payerRole: string;
  payeeRole: string;
  agreementType: P2PAgreementType;
  documentTitle: string;
  subjectReference: string | null;
  canConfirm: boolean;
};

export type P2PAgreementDetailResponse = {
  agreement: PublicP2PAgreement;
  lenderName: string;
  lenderEmail: string | null;
  borrowerName: string;
  borrowerEmail: string | null;
  schedule: P2PSchedulePeriod[];
  repayments: P2PRepaymentSummary[];
};

export type P2PPublicViewResponse = {
  agreement: {
    id: string;
    agreementType: P2PAgreementType;
    subjectReference: string | null;
    lenderName: string;
    borrowerFirstName: string;
    borrowerOnAssist: boolean;
    principalAmount: number;
    interestAmount: number;
    totalRepayable: number;
    repaidTotal: number;
    outstanding: number;
    purpose: string | null;
    dueAt: string;
    status: P2PAgreementStatus;
    proposedAt: string;
    governingLawCountry: string;
    agreementDocumentTitle: string | null;
    agreementDocumentBody: string | null;
    agreementDocumentHash: string | null;
    agreementVersion: number;
    acceptedDocumentHash: string | null;
    acceptedAt: string | null;
    repayments: P2PRepaymentSummary[];
  };
};

export type P2PAgreementActionResponse = {
  agreement: PublicP2PAgreement;
  nextStep?: string;
};

/** repay()/confirm() also return the affected payment, so the UI can offer a receipt. */
export type P2PRepaymentActionResponse = {
  agreement?: PublicP2PAgreement;
  repayment: P2PRepaymentSummary;
  nextStep?: string;
};

export type AdminPublicP2PAgreement = PublicP2PAgreement & {
  lenderName: string;
  lenderEmail: string;
  borrowerName: string;
  borrowerEmail: string;
};

export type P2POversightSummary = {
  activeCount: number;
  activeOutstanding: number;
  defaultedCount: number;
  defaultedOutstanding: number;
};

export type P2PAgreementsOversightListResponse = {
  agreements: AdminPublicP2PAgreement[];
  summary: P2POversightSummary;
};

export type TradeCreditAgreementStatus = "PROPOSED" | "ACTIVE" | "DECLINED" | "CANCELLED" | "COMPLETED" | "DEFAULTED";

export type PublicTradeCreditAgreement = {
  id: string;
  supplierId: string;
  branchId: string | null;
  pendingApproval: boolean;
  buyerId: string;
  goodsDescription: string;
  agreementType: "GOODS" | "SERVICE";
  slaSummary: string | null;
  governingLawCountry: string;
  agreementDocumentTitle: string | null;
  agreementDocumentBody: string | null;
  agreementDocumentHash: string | null;
  agreementVersion: number;
  invoiceDocumentId: string | null;
  acceptedDocumentHash: string | null;
  acceptedAt: string | null;
  creditAmount: number;
  repaidTotal: number;
  outstanding: number;
  dueAt: string;
  status: TradeCreditAgreementStatus;
  proposedAt: string;
  respondedAt: string | null;
  completedAt: string | null;
  defaultedAt: string | null;
  reminderSentAt: string | null;
  buyerPhone: string | null;
  buyerWhatsappOptIn: boolean;
  whatsappInviteSentAt: string | null;
  createdAt: string;
};

export type TradeCreditBuyerLookupResponse = {
  buyerName: string;
  verificationLevel: VerificationLevel;
  assistScore: number;
  confidence: AtsConfidence;
  financialTrustTier: "NEW" | "GROWING" | "ESTABLISHED" | "TRUSTED" | "PREMIER";
  onTimePaymentRate: number;
  totalAgreements: number;
  completedAgreements: number;
  defaultedAgreements: number;
  activeAgreements: number;
};

export type P2PBorrowerLookupResponse = {
  borrowerName: string;
  verificationLevel: VerificationLevel;
  assistScore: number;
  confidence: AtsConfidence;
  financialTrustTier: "NEW" | "GROWING" | "ESTABLISHED" | "TRUSTED" | "PREMIER";
  onTimePaymentRate: number;
  totalAgreements: number;
  completedAgreements: number;
  defaultedAgreements: number;
  activeAgreements: number;
};

export type TradeCreditAgreementCreateResponse = {
  agreement: PublicTradeCreditAgreement;
  nextStep: "AWAIT_BUYER_RESPONSE";
};

export type PublicTradeCreditAgreementWithParties = PublicTradeCreditAgreement & {
  buyerName: string;
  supplierName: string;
};

export type TradeCreditAgreementsMineListResponse = {
  agreements: PublicTradeCreditAgreementWithParties[];
};

export type TradeCreditRepaymentSummary = {
  id: string;
  amount: number;
  paidAt: string;
};

export type TradeCreditAgreementDetailResponse = {
  agreement: PublicTradeCreditAgreement;
  supplierName: string;
  supplierEmail: string | null;
  buyerName: string;
  buyerEmail: string | null;
  repayments: TradeCreditRepaymentSummary[];
};

export type PublicBusinessProfile = {
  businessName: string;
  cacNumber: string | null;
  address: string | null;
  /** Data URL of the business logo, shown on invoices and receipts. */
  logo: string | null;
  verified: boolean;
  verifiedAt: string | null;
};

export type BusinessProfileResponse = {
  profile: PublicBusinessProfile | null;
};

/** Result of a bulk product CSV import into the catalog. */
export type CatalogImportResponse = {
  imported: number;
  updated: number;
  skipped: number;
};

export type CustomerSource = "MANUAL" | "INVOICE" | "INVOICE_SCAN" | "TRADE_CREDIT";

export type PublicBusinessCustomer = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  source: CustomerSource;
  createdAt: string;
  updatedAt: string;
};

export type CustomersListResponse = {
  customers: PublicBusinessCustomer[];
};

export type SaveCustomerResponse = {
  customer: PublicBusinessCustomer | null;
};

export type PublicBusinessCatalogItem = {
  id: string;
  name: string;
  unitPrice: number | null;
  timesUsed: number;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type BusinessCatalogListResponse = {
  items: PublicBusinessCatalogItem[];
};

export type BusinessDocumentKind = "INVOICE" | "RECEIPT";

export type BusinessDocumentItem = {
  description: string;
  quantity?: string;
  unitCost?: string;
};

export type PublicBusinessDocument = {
  id: string;
  kind: BusinessDocumentKind;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  items: BusinessDocumentItem[];
  totalSold: number;
  amountPaid: number;
  balance: number;
  channel: string;
  createdAt: string;
};

export type PublicBusinessDocumentGroup = {
  id: string;
  document: PublicBusinessDocument;
  deliveries: PublicBusinessDocument[];
  firstSentAt: string;
  latestSentAt: string;
};

function normalizeBusinessDocumentText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function normalizeBusinessDocumentPhone(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

function normalizeBusinessDocumentMoney(value: number) {
  return Number(value || 0).toFixed(2);
}

function normalizeBusinessDocumentItems(items: BusinessDocumentItem[]) {
  return JSON.stringify(
    items.map((item) => ({
      description: normalizeBusinessDocumentText(item.description),
      quantity: normalizeBusinessDocumentText(item.quantity),
      unitCost: normalizeBusinessDocumentMoney(Number(item.unitCost) || 0)
    }))
  );
}

export function businessDocumentGroupKey(document: PublicBusinessDocument) {
  return [
    document.kind,
    normalizeBusinessDocumentText(document.customerName),
    normalizeBusinessDocumentPhone(document.customerPhone),
    normalizeBusinessDocumentText(document.customerEmail),
    normalizeBusinessDocumentMoney(document.totalSold),
    normalizeBusinessDocumentMoney(document.amountPaid),
    normalizeBusinessDocumentMoney(document.balance),
    normalizeBusinessDocumentItems(document.items)
  ].join("|");
}

export function groupBusinessDocuments(documents: PublicBusinessDocument[]) {
  const grouped = new Map<string, PublicBusinessDocument[]>();
  for (const document of documents) {
    const key = businessDocumentGroupKey(document);
    grouped.set(key, [...(grouped.get(key) ?? []), document]);
  }

  return [...grouped.entries()]
    .map(([id, deliveries]): PublicBusinessDocumentGroup => {
      const sorted = [...deliveries].sort(
        (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      );
      const firstSentAt = sorted[sorted.length - 1]?.createdAt ?? sorted[0]?.createdAt ?? "";
      const latestSentAt = sorted[0]?.createdAt ?? firstSentAt;
      return {
        id,
        document: sorted[0],
        deliveries: sorted,
        firstSentAt,
        latestSentAt
      };
    })
    .sort((left, right) => new Date(right.latestSentAt).getTime() - new Date(left.latestSentAt).getTime());
}

export type DocumentsListResponse = {
  documents: PublicBusinessDocument[];
};

export type RecordDocumentResponse = {
  document: PublicBusinessDocument;
};

export type TradeCreditPublicViewResponse = {
  agreement: {
    id: string;
    businessName: string;
    businessVerified: boolean;
    buyerFirstName: string;
    buyerOnAssist: boolean;
    goodsDescription: string;
    agreementType: "GOODS" | "SERVICE";
    slaSummary: string | null;
    governingLawCountry: string;
    agreementDocumentTitle: string | null;
    agreementDocumentBody: string | null;
    agreementDocumentHash: string | null;
    agreementVersion: number;
    acceptedDocumentHash: string | null;
    acceptedAt: string | null;
    creditAmount: number;
    repaidTotal: number;
    outstanding: number;
    dueAt: string;
    status: TradeCreditAgreementStatus;
    proposedAt: string;
    repayments: TradeCreditRepaymentSummary[];
  };
};

export type TradeCreditAgreementActionResponse = {
  agreement: PublicTradeCreditAgreement;
  nextStep?: string;
};

export type AdminPublicTradeCreditAgreement = PublicTradeCreditAgreement & {
  supplierName: string;
  supplierEmail: string;
  buyerName: string;
  buyerEmail: string;
};

export type TradeCreditOversightSummary = {
  activeCount: number;
  activeOutstanding: number;
  defaultedCount: number;
  defaultedOutstanding: number;
};

export type TradeCreditAgreementsOversightListResponse = {
  agreements: AdminPublicTradeCreditAgreement[];
  summary: TradeCreditOversightSummary;
};

export type TradeCreditSendDueRemindersResponse = {
  remindersSent: number;
};

// Shared agreement-type UI spec (labels, placeholders, allowed cadences) used by
// both the web and mobile create flows. Re-exported last: agreement-ui.ts only
// type-imports from here, so there is no runtime cycle.
export * from "./agreement-ui";

// Brand identity + configurable primary domain (single source of truth).
export * from "./brand";
