"use client";

import {
  atsEventLabel,
  atsEventPoints,
  auditActions,
  notificationChannels,
  notificationDeliveryStatuses,
  notificationTemplateKeys,
  notificationTemplateVersionStatuses,
  notificationTypes,
  reportCategories,
  type AdminReportsListResponse,
  type CooperativesOversightListResponse,
  type AssistScoreResponse,
  type AuditAction,
  type AuditLogsListResponse,
  type CooperativeAuditLogsResponse,
  type CooperativeBulkMemberResult,
  type CooperativeDetailResponse,
  type CooperativeMyInvitationsListResponse,
  type CooperativeProposalsListResponse,
  type P2PAgreementsMineListResponse,
  type P2PAgreementsOversightListResponse,
  type TradeCreditAgreementsMineListResponse,
  type TradeCreditAgreementsOversightListResponse,
  type TradeCreditBuyerLookupResponse,
  type CooperativesListResponse,
  type CyclesListResponse,
  type GovernanceProposalsListResponse,
  type GroupDetailResponse,
  type GroupsListResponse,
  type IdentityVerificationResponse,
  type LoginResponse,
  type UserRole,
  type NotificationChannel,
  type NotificationDeliveriesListResponse,
  type NotificationDeliveryStatus,
  type NotificationTemplateCatalogResponse,
  type NotificationTemplateKey,
  type NotificationTemplatePreviewResponse,
  type NotificationTemplateTestSendHistoryResponse,
  type NotificationTemplateVersionDiffResponse,
  type NotificationTemplateVersionsResponse,
  type NotificationTemplateVersionStatus,
  type NotificationType,
  type NotificationsListResponse,
  type ReportCategory,
  type ReportsMineListResponse,
  type WalletResponse,
  type WalletTransactionsListResponse
} from "@assist/shared";
import { FormEvent, useState } from "react";
import {
  addCooperativeMember,
  approveNotificationTemplateVersion,
  assignReport,
  createReport,
  bulkAddCooperativeMembers,
  createNotificationTemplateVersion,
  createCooperative,
  createGroup,
  createGovernanceProposal,
  createMemberExitProposal,
  createWallet,
  castGovernanceVote,
  depositToWallet,
  withdrawFromWallet,
  evaluateCycle,
  extendGovernanceVoting,
  getCooperativeAuditLogs,
  getCooperativeDetail,
  getAdminOverview,
  getAuditLogs,
  getGroupDetail,
  getMyAssistScore,
  getNotificationDeliveries,
  getWalletTransactions,
  getNotificationTemplateCatalog,
  getNotificationTemplateTestSends,
  getNotificationTemplateVersionDiff,
  getNotificationTemplateVersions,
  getNotifications,
  getUserAssistScore,
  getWallet,
  inviteGroupMember,
  listGroupCycles,
  listGovernanceProposals,
  listAdminReports,
  listAllCooperativesForOversight,
  listAllP2PAgreementsForOversight,
  listCooperatives,
  listCooperativeProposals,
  listGroups,
  listMyCooperativeInvitations,
  listMyReports,
  listMyP2PAgreements,
  login,
  registerAccount,
  cancelP2PAgreement,
  cancelTradeCreditAgreement,
  evaluateP2PAgreement,
  evaluateTradeCreditAgreement,
  markNotificationRead,
  payContribution,
  processPayout,
  processNotificationDeliveries,
  previewNotificationTemplate,
  proposeP2PAgreement,
  castCooperativeProposalVote,
  promoteCooperativeMember,
  proposeCooperativeDemotion,
  proposeCooperativeRemoval,
  recordCommunityTrustSignal,
  repayP2PAgreement,
  sendP2PDueReminders,
  sendTradeCreditDueReminders,
  listAllTradeCreditAgreementsForOversight,
  listMyTradeCreditAgreements,
  lookupTradeCreditBuyer,
  proposeTradeCreditAgreement,
  repayTradeCreditAgreement,
  respondToTradeCreditAgreement,
  resolveReport,
  respondToCooperativeInvitation,
  respondToP2PAgreement,
  retryNotificationDelivery,
  restoreNotificationTemplateVersionDraft,
  sendNotificationTemplateTest,
  reviewJoinRequest,
  startGroup,
  verifyIdentity,
  type AdminOverview,
  type CreateGroupPayload
} from "../lib/api";

const defaultGroupForm: CreateGroupPayload = {
  name: "Assist Pilot Group",
  description: "Monthly rotational contribution group",
  contributionAmount: 5000,
  contributionFrequency: "MONTHLY",
  memberCap: 12,
  visibility: "PUBLIC",
  collectionMethod: "WALLET",
  adminFeeEnabled: false,
  adminFeeAmount: 0,
  trustTier: "STANDARD",
  enforcementMode: "STANDARD",
  payoutMethod: "ROTATIONAL",
  payoutOrderMethod: "FIXED_ORDER"
};

type WebPage = "overview" | "trust" | "trustSearch" | "security" | "money" | "groups" | "cooperatives" | "ops";
type AccountRole = Extract<UserRole, "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN">;
type AuthMode = "login" | "register";

const webPages: Array<{ id: WebPage; label: string; kicker: string }> = [
  { id: "overview", label: "Overview", kicker: "Command" },
  { id: "trust", label: "Trust Profile", kicker: "ATS" },
  { id: "trustSearch", label: "Trust Search", kicker: "Customer" },
  { id: "security", label: "Security", kicker: "Access" },
  { id: "money", label: "Wallet & Identity", kicker: "Member" },
  { id: "groups", label: "Groups", kicker: "Cycles" },
  { id: "cooperatives", label: "Cooperatives", kicker: "Governance" },
  { id: "ops", label: "Operations", kicker: "Risk" }
];

const webNavSections: Array<{ label: string; pages: WebPage[] }> = [
  { label: "Core", pages: ["overview", "money"] },
  { label: "Trust", pages: ["trust", "trustSearch", "security"] },
  { label: "Growth", pages: ["groups", "cooperatives"] },
  { label: "Admin", pages: ["ops"] }
];

const accountRoleOptions: Array<{ role: AccountRole; title: string; description: string; symbol: string }> = [
  {
    role: "INDIVIDUAL_USER",
    title: "Individual",
    description: "Manage personal trust scores and participate in verified contribution groups.",
    symbol: "I"
  },
  {
    role: "GROUP_ADMIN",
    title: "Business",
    description: "Handle invoicing, trade agreements, and credit sales with institutional reliability.",
    symbol: "B"
  },
  {
    role: "COOPERATIVE_ADMIN",
    title: "Cooperative",
    description: "Manage contribution circles and community lending with full transparency.",
    symbol: "C"
  }
];

export function AdminLogin() {
  const [session, setSession] = useState<LoginResponse | null>(null);
  const [activePage, setActivePage] = useState<WebPage>("overview");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("admin@assist.local");
  const [phone, setPhone] = useState("+2348012345678");
  const [firstName, setFirstName] = useState("Assist");
  const [lastName, setLastName] = useState("Member");
  const [selectedAccountRole, setSelectedAccountRole] = useState<AccountRole>("INDIVIDUAL_USER");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [groupSearch, setGroupSearch] = useState("");
  const [groupFrequencyFilter, setGroupFrequencyFilter] = useState<"ALL" | CreateGroupPayload["contributionFrequency"]>("ALL");
  const [groupTrustTierFilter, setGroupTrustTierFilter] = useState<"ALL" | CreateGroupPayload["trustTier"]>("ALL");
  const [status, setStatus] = useState<"idle" | "submitting">("idle");
  const [actionStatus, setActionStatus] = useState<
    | "idle"
    | "wallet"
    | "identity"
    | "group"
    | "start"
    | "cycle"
    | "evaluate"
    | "payout"
    | "score"
    | "trust"
    | "delivery"
    | "template"
    | "governance"
    | "deposit"
    | "withdraw"
    | "cooperative"
    | "report"
    | "p2p"
    | "tradeCredit"
  >("idle");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [assistScore, setAssistScore] = useState<AssistScoreResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogsListResponse>({
    auditLogs: [],
    exportColumns: []
  });
  const [myReports, setMyReports] = useState<ReportsMineListResponse>({ reports: [] });
  const [adminReports, setAdminReports] = useState<AdminReportsListResponse>({ reports: [] });
  const [cooperativeOversight, setCooperativeOversight] = useState<CooperativesOversightListResponse>({ cooperatives: [] });
  const [p2pOversight, setP2pOversight] = useState<P2PAgreementsOversightListResponse>({
    agreements: [],
    summary: { activeCount: 0, activeOutstanding: 0, defaultedCount: 0, defaultedOutstanding: 0 }
  });
  const [p2pOversightFilter, setP2pOversightFilter] = useState<"ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED">("ALL");
  const [myTradeCreditAgreements, setMyTradeCreditAgreements] = useState<TradeCreditAgreementsMineListResponse>({
    agreements: []
  });
  const [tcBuyerEmail, setTcBuyerEmail] = useState("");
  const [tcBuyerName, setTcBuyerName] = useState("");
  const [tcGoodsDescription, setTcGoodsDescription] = useState("");
  const [tcCreditAmount, setTcCreditAmount] = useState("5000");
  const [tcDueAt, setTcDueAt] = useState("");
  const [tcBuyerPhone, setTcBuyerPhone] = useState("");
  const [tcBuyerWhatsappOptIn, setTcBuyerWhatsappOptIn] = useState(false);
  const [tcRepaymentDraft, setTcRepaymentDraft] = useState<Record<string, string>>({});
  const [tcBuyerLookupEmail, setTcBuyerLookupEmail] = useState("");
  const [tcBuyerLookupResult, setTcBuyerLookupResult] = useState<TradeCreditBuyerLookupResponse | null>(null);
  const [tradeCreditOversight, setTradeCreditOversight] = useState<TradeCreditAgreementsOversightListResponse>({
    agreements: [],
    summary: { activeCount: 0, activeOutstanding: 0, defaultedCount: 0, defaultedOutstanding: 0 }
  });
  const [tcOversightFilter, setTcOversightFilter] = useState<"ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED">("ALL");
  const [reportCategory, setReportCategory] = useState<ReportCategory>("OTHER");
  const [reportDescription, setReportDescription] = useState("");
  const [reportStatusFilter, setReportStatusFilter] = useState<"OPEN" | "UNDER_REVIEW" | "ALL">("OPEN");
  const [resolutionNotesDraft, setResolutionNotesDraft] = useState<Record<string, string>>({});
  const [notifications, setNotifications] = useState<NotificationsListResponse>({
    notifications: [],
    unreadCount: 0
  });
  const [notificationDeliveries, setNotificationDeliveries] = useState<NotificationDeliveriesListResponse>({
    deliveries: [],
    metrics: {
      queued: 0,
      skipped: 0,
      sent: 0,
      failed: 0,
      total: 0
    }
  });
  const [notificationFilterStatus, setNotificationFilterStatus] = useState<"ALL" | "READ" | "UNREAD">("ALL");
  const [notificationFilterType, setNotificationFilterType] = useState<NotificationType | "ALL">("ALL");
  const [deliveryFilterChannel, setDeliveryFilterChannel] = useState<NotificationChannel | "ALL">("ALL");
  const [deliveryFilterStatus, setDeliveryFilterStatus] = useState<NotificationDeliveryStatus | "ALL">("ALL");
  const [templateKey, setTemplateKey] = useState<NotificationTemplateKey>("GROUP_STARTED");
  const [templateChannel, setTemplateChannel] = useState<NotificationChannel>("IN_APP");
  const [templateLocale, setTemplateLocale] = useState("en-NG");
  const [templateVariables, setTemplateVariables] = useState('{"groupName":"Assist Demo Group"}');
  const [templatePreview, setTemplatePreview] = useState<NotificationTemplatePreviewResponse | null>(null);
  const [templateCatalog, setTemplateCatalog] = useState<NotificationTemplateCatalogResponse | null>(null);
  const [templateVersions, setTemplateVersions] = useState<NotificationTemplateVersionsResponse>({ versions: [] });
  const [templateVersionStatus, setTemplateVersionStatus] = useState<NotificationTemplateVersionStatus | "ALL">("ALL");
  const [templateDraftTitle, setTemplateDraftTitle] = useState("Assist group active");
  const [templateDraftBody, setTemplateDraftBody] = useState("{{groupName}} is active on Assist.");
  const [templateVersionDiff, setTemplateVersionDiff] = useState<NotificationTemplateVersionDiffResponse | null>(null);
  const [templateTestSends, setTemplateTestSends] = useState<NotificationTemplateTestSendHistoryResponse>({
    exportColumns: [],
    history: [],
    notifications: []
  });
  const [templateHistoryKey, setTemplateHistoryKey] = useState<NotificationTemplateKey | "ALL">("ALL");
  const [templateHistoryChannel, setTemplateHistoryChannel] = useState<NotificationChannel | "ALL">("ALL");
  const [templateHistoryStatus, setTemplateHistoryStatus] = useState<NotificationDeliveryStatus | "ALL">("ALL");
  const [auditFilterAction, setAuditFilterAction] = useState<AuditAction | "ALL">("ALL");
  const [auditFilterTargetType, setAuditFilterTargetType] = useState("");
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionsListResponse>({ transactions: [] });
  const [depositAmount, setDepositAmount] = useState("5000");
  const [withdrawAmount, setWithdrawAmount] = useState("1000");
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const [transactionsTake, setTransactionsTake] = useState(10);
  const [cooperatives, setCooperatives] = useState<CooperativesListResponse>({ cooperatives: [] });
  const [myCooperativeInvitations, setMyCooperativeInvitations] = useState<CooperativeMyInvitationsListResponse>({ invitations: [] });
  const [selectedCooperative, setSelectedCooperative] = useState<CooperativeDetailResponse | null>(null);
  const [newCooperativeName, setNewCooperativeName] = useState("");
  const [newCooperativeDescription, setNewCooperativeDescription] = useState("");
  const [newCooperativeLegalName, setNewCooperativeLegalName] = useState("");
  const [newCooperativeRegistrationNumber, setNewCooperativeRegistrationNumber] = useState("");
  const [newCooperativeTin, setNewCooperativeTin] = useState("");
  const [newCooperativeCertificateReference, setNewCooperativeCertificateReference] = useState("");
  const [addCooperativeMemberEmail, setAddCooperativeMemberEmail] = useState("");
  const [bulkMembersText, setBulkMembersText] = useState("");
  const [bulkMembersResults, setBulkMembersResults] = useState<CooperativeBulkMemberResult[] | null>(null);
  const [cooperativeAuditLogs, setCooperativeAuditLogs] = useState<CooperativeAuditLogsResponse | null>(null);
  const [cooperativeProposals, setCooperativeProposals] = useState<CooperativeProposalsListResponse>({ proposals: [] });
  const [myP2PAgreements, setMyP2PAgreements] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [p2pBorrowerEmail, setP2pBorrowerEmail] = useState("");
  const [p2pPrincipalAmount, setP2pPrincipalAmount] = useState("10000");
  const [p2pInterestAmount, setP2pInterestAmount] = useState("1000");
  const [p2pDueAt, setP2pDueAt] = useState("");
  const [p2pPurpose, setP2pPurpose] = useState("");
  const [p2pBorrowerPhone, setP2pBorrowerPhone] = useState("");
  const [p2pBorrowerWhatsappOptIn, setP2pBorrowerWhatsappOptIn] = useState(false);
  const [p2pRepaymentDraft, setP2pRepaymentDraft] = useState<Record<string, string>>({});
  const [governanceReasonDraft, setGovernanceReasonDraft] = useState<Record<string, string>>({});
  const [identity, setIdentity] = useState<IdentityVerificationResponse | null>(null);
  const [groups, setGroups] = useState<GroupsListResponse>({ groups: [] });
  const [selectedGroup, setSelectedGroup] = useState<GroupDetailResponse | null>(null);
  const [selectedMemberScore, setSelectedMemberScore] = useState<{
    memberName: string;
    score: AssistScoreResponse;
  } | null>(null);
  const [cycles, setCycles] = useState<CyclesListResponse>({ cycles: [] });
  const [governanceProposals, setGovernanceProposals] = useState<GovernanceProposalsListResponse>({ proposals: [] });
  const [proposedOrderIds, setProposedOrderIds] = useState<string[]>([]);
  const [exitTargetUserId, setExitTargetUserId] = useState("");
  const [exitReason, setExitReason] = useState("");
  const [groupForm, setGroupForm] = useState<CreateGroupPayload>(defaultGroupForm);
  const [inviteEmail, setInviteEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardNotice, setDashboardNotice] = useState<string | null>(null);

  function templateHistoryFilters() {
    return {
      channel: templateHistoryChannel,
      status: templateHistoryStatus,
      take: 10,
      templateKey: templateHistoryKey
    };
  }

  function templateVersionFilters() {
    return {
      channel: templateChannel,
      locale: templateLocale,
      status: templateVersionStatus,
      take: 10,
      templateKey
    };
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setError(null);
    setAuthNotice(null);

    try {
      const nextSession = await login(email, password);
      setSession(nextSession);
      const accessToken = nextSession.tokens.accessToken;
      const [
        nextOverview,
        nextWallet,
        nextWalletTransactions,
        nextGroups,
        nextCooperatives,
        nextMyCooperativeInvitations,
        nextMyReports,
        nextMyP2PAgreements,
        nextMyTradeCreditAgreements,
        nextAssistScore,
        nextNotifications,
        nextAuditLogs,
        nextDeliveries,
        nextTemplateCatalog,
        nextTemplateVersions,
        nextTemplateTestSends
      ] =
        await Promise.all([
        getAdminOverview(accessToken),
        getWallet(accessToken),
        getWalletTransactions(accessToken),
        listGroups(accessToken),
        listCooperatives(accessToken),
        listMyCooperativeInvitations(accessToken),
        listMyReports(accessToken),
        listMyP2PAgreements(accessToken),
        listMyTradeCreditAgreements(accessToken),
        getMyAssistScore(accessToken),
        getNotifications(accessToken, {
          status: notificationFilterStatus,
          type: notificationFilterType,
          take: 25
        }),
        getAuditLogs(accessToken, {
          action: auditFilterAction,
          targetType: auditFilterTargetType,
          take: 50
        }),
        getNotificationDeliveries(accessToken, {
          channel: deliveryFilterChannel,
          status: deliveryFilterStatus,
          take: 25
        }),
        getNotificationTemplateCatalog(accessToken),
        getNotificationTemplateVersions(accessToken, templateVersionFilters()),
        getNotificationTemplateTestSends(accessToken, templateHistoryFilters())
      ]);

      setOverview(nextOverview);
      setWallet(nextWallet);
      setWalletTransactions(nextWalletTransactions);
      setGroups(nextGroups);
      setCooperatives(nextCooperatives);
      setMyCooperativeInvitations(nextMyCooperativeInvitations);
      setMyReports(nextMyReports);
      setMyP2PAgreements(nextMyP2PAgreements);
      setMyTradeCreditAgreements(nextMyTradeCreditAgreements);
      setAssistScore(nextAssistScore);
      if (nextSession.user.role === "PLATFORM_ADMIN") {
        const [nextAdminReports, nextCooperativeOversight, nextP2pOversight, nextTradeCreditOversight] = await Promise.all([
          listAdminReports(accessToken, { status: reportStatusFilter === "ALL" ? undefined : reportStatusFilter }),
          listAllCooperativesForOversight(accessToken),
          listAllP2PAgreementsForOversight(accessToken, p2pOversightFilter === "ALL" ? undefined : p2pOversightFilter),
          listAllTradeCreditAgreementsForOversight(accessToken, tcOversightFilter === "ALL" ? undefined : tcOversightFilter)
        ]);
        setAdminReports(nextAdminReports);
        setCooperativeOversight(nextCooperativeOversight);
        setP2pOversight(nextP2pOversight);
        setTradeCreditOversight(nextTradeCreditOversight);
      }
      setNotifications(nextNotifications);
      setAuditLogs(nextAuditLogs);
      setNotificationDeliveries(nextDeliveries);
      setTemplateCatalog(nextTemplateCatalog);
      setTemplateVersions(nextTemplateVersions);
      setTemplateTestSends(nextTemplateTestSends);
      if (nextGroups.groups[0]) {
        await loadGroupWorkspace(accessToken, nextGroups.groups[0].id);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in.");
    } finally {
      setStatus("idle");
    }
  }

  async function onRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setError(null);
    setAuthNotice(null);

    try {
      await registerAccount({
        email,
        phone,
        firstName,
        lastName,
        password,
        role: selectedAccountRole
      });
      setAuthMode("login");
      setAuthNotice("Account created. Sign in after completing email and phone verification.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create account.");
    } finally {
      setStatus("idle");
    }
  }

  async function onCreateWallet() {
    if (!session) {
      return;
    }

    setActionStatus("wallet");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      setWallet(await createWallet(session.tokens.accessToken));
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create wallet.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onDepositToWallet() {
    if (!session) {
      return;
    }

    const amount = Number(depositAmount);
    if (!Number.isFinite(amount) || amount < 100) {
      setDashboardError("Enter a deposit amount of at least NGN 100.");
      return;
    }

    setActionStatus("deposit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await depositToWallet(session.tokens.accessToken, amount);
      setWallet({ wallet: result.wallet, nextStep: "IDENTITY_VERIFICATION" });
      setWalletTransactions(await getWalletTransactions(session.tokens.accessToken, transactionsTake));
      setDashboardNotice(`Deposited NGN ${amount.toLocaleString()}. New balance: NGN ${result.wallet.balance.toLocaleString()}.`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to deposit funds.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onWithdrawFromWallet() {
    if (!session) {
      return;
    }

    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount < 100) {
      setDashboardError("Enter a withdrawal amount of at least NGN 100.");
      return;
    }

    setActionStatus("withdraw");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await withdrawFromWallet(session.tokens.accessToken, amount);
      setWallet({ wallet: result.wallet, nextStep: "IDENTITY_VERIFICATION" });
      setWalletTransactions(await getWalletTransactions(session.tokens.accessToken, transactionsTake));
      setDashboardNotice(`Withdrew NGN ${amount.toLocaleString()}. New balance: NGN ${result.wallet.balance.toLocaleString()}.`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to withdraw funds.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onLoadMoreTransactions() {
    if (!session) {
      return;
    }

    const nextTake = transactionsTake + 10;
    setActionStatus("deposit");
    setDashboardError(null);

    try {
      setTransactionsTake(nextTake);
      setWalletTransactions(await getWalletTransactions(session.tokens.accessToken, nextTake));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load more transactions.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCreateCooperative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !session ||
      !newCooperativeName.trim() ||
      !newCooperativeLegalName.trim() ||
      !newCooperativeRegistrationNumber.trim() ||
      !newCooperativeTin.trim() ||
      !newCooperativeCertificateReference.trim()
    ) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const created = await createCooperative(session.tokens.accessToken, {
        name: newCooperativeName.trim(),
        description: newCooperativeDescription.trim() || undefined,
        legalName: newCooperativeLegalName.trim(),
        registrationNumber: newCooperativeRegistrationNumber.trim(),
        tin: newCooperativeTin.trim(),
        registrationCertificateReference: newCooperativeCertificateReference.trim()
      });
      setNewCooperativeName("");
      setNewCooperativeDescription("");
      setNewCooperativeLegalName("");
      setNewCooperativeRegistrationNumber("");
      setNewCooperativeTin("");
      setNewCooperativeCertificateReference("");
      setCooperatives(await listCooperatives(session.tokens.accessToken));
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, created.cooperative.id));
      setDashboardNotice(`Cooperative "${created.cooperative.name}" created and is pending verification.`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create cooperative.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onSelectCooperative(cooperativeId: string) {
    if (!session) {
      return;
    }

    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const [nextDetail, nextProposals] = await Promise.all([
        getCooperativeDetail(session.tokens.accessToken, cooperativeId),
        listCooperativeProposals(session.tokens.accessToken, cooperativeId)
      ]);
      setSelectedCooperative(nextDetail);
      setCooperativeProposals(nextProposals);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load cooperative.");
    }
  }

  async function onAddCooperativeMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !selectedCooperative || !addCooperativeMemberEmail.trim()) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await addCooperativeMember(session.tokens.accessToken, selectedCooperative.cooperative.id, addCooperativeMemberEmail.trim());
      setAddCooperativeMemberEmail("");
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setDashboardNotice("Member added to cooperative.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to add cooperative member.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onBulkAddCooperativeMembers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !selectedCooperative || !bulkMembersText.trim()) {
      return;
    }

    const members = bulkMembersText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [email, firstName, lastName, phone] = line.split(",").map((part) => part.trim());
        return { email, firstName, lastName, phone };
      });

    if (!members.length) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);
    setBulkMembersResults(null);

    try {
      const response = await bulkAddCooperativeMembers(session.tokens.accessToken, selectedCooperative.cooperative.id, members);
      setBulkMembersResults(response.results);
      setBulkMembersText("");
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setDashboardNotice(`Processed ${response.results.length} member row(s).`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to bulk-add cooperative members.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRespondToCooperativeInvitation(invitationId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await respondToCooperativeInvitation(session.tokens.accessToken, invitationId, status);
      const [nextInvitations, nextCooperatives] = await Promise.all([
        listMyCooperativeInvitations(session.tokens.accessToken),
        listCooperatives(session.tokens.accessToken)
      ]);
      setMyCooperativeInvitations(nextInvitations);
      setCooperatives(nextCooperatives);
      setDashboardNotice(status === "ACCEPTED" ? "Invitation accepted." : "Invitation declined.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to respond to invitation.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onFileReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || reportDescription.trim().length < 10) {
      return;
    }

    setActionStatus("report");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await createReport(session.tokens.accessToken, {
        category: reportCategory,
        description: reportDescription.trim()
      });
      setReportDescription("");
      setMyReports(await listMyReports(session.tokens.accessToken));
      setDashboardNotice("Report filed. You'll be notified once it's reviewed.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to file report.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRefreshAdminReports(status: "OPEN" | "UNDER_REVIEW" | "ALL") {
    if (!session) {
      return;
    }

    setReportStatusFilter(status);
    setActionStatus("report");
    setDashboardError(null);

    try {
      setAdminReports(await listAdminReports(session.tokens.accessToken, { status: status === "ALL" ? undefined : status }));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load reports queue.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRefreshP2pOversight(status: "ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED") {
    if (!session) {
      return;
    }

    setP2pOversightFilter(status);
    setActionStatus("p2p");
    setDashboardError(null);

    try {
      setP2pOversight(await listAllP2PAgreementsForOversight(session.tokens.accessToken, status === "ALL" ? undefined : status));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load P2P oversight list.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onSendP2pDueReminders() {
    if (!session) {
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await sendP2PDueReminders(session.tokens.accessToken);
      setDashboardNotice(`Sent reminders for ${result.remindersSent} agreement(s) due soon.`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to send due reminders.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onAssignReport(reportId: string) {
    if (!session) {
      return;
    }

    setActionStatus("report");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await assignReport(session.tokens.accessToken, reportId);
      setAdminReports(await listAdminReports(session.tokens.accessToken, { status: reportStatusFilter === "ALL" ? undefined : reportStatusFilter }));
      setDashboardNotice("Report assigned to you.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to assign report.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onResolveReport(reportId: string, status: "RESOLVED" | "DISMISSED") {
    if (!session) {
      return;
    }

    const notes = resolutionNotesDraft[reportId]?.trim() ?? "";
    if (notes.length < 5) {
      setDashboardError("Resolution notes must be at least 5 characters.");
      return;
    }

    setActionStatus("report");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await resolveReport(session.tokens.accessToken, reportId, status, notes);
      setResolutionNotesDraft((current) => {
        const next = { ...current };
        delete next[reportId];
        return next;
      });
      const [nextAdminReports, nextMyReports] = await Promise.all([
        listAdminReports(session.tokens.accessToken, { status: reportStatusFilter === "ALL" ? undefined : reportStatusFilter }),
        listMyReports(session.tokens.accessToken)
      ]);
      setAdminReports(nextAdminReports);
      setMyReports(nextMyReports);
      setDashboardNotice(status === "RESOLVED" ? "Report resolved." : "Report dismissed.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to resolve report.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onPromoteCooperativeMember(memberId: string) {
    if (!session || !selectedCooperative) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await promoteCooperativeMember(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId);
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setDashboardNotice("Member promoted to admin.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to promote member.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProposeCooperativeDemotion(memberId: string) {
    if (!session || !selectedCooperative) {
      return;
    }

    const reason = governanceReasonDraft[memberId]?.trim() ?? "";
    if (reason.length < 10) {
      setDashboardError("Reason must be at least 10 characters.");
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await proposeCooperativeDemotion(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId, reason);
      setCooperativeProposals(await listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setDashboardNotice("Demotion proposal created. Other admins must vote.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to propose demotion.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProposeCooperativeRemoval(memberId: string) {
    if (!session || !selectedCooperative) {
      return;
    }

    const reason = governanceReasonDraft[memberId]?.trim() ?? "";
    if (reason.length < 10) {
      setDashboardError("Reason must be at least 10 characters.");
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await proposeCooperativeRemoval(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId, reason);
      setCooperativeProposals(await listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setDashboardNotice("Removal proposal created. Other admins must vote.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to propose removal.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCastCooperativeProposalVote(proposalId: string, vote: "APPROVE" | "REJECT") {
    if (!session || !selectedCooperative) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await castCooperativeProposalVote(session.tokens.accessToken, proposalId, vote);
      const [nextProposals, nextDetail] = await Promise.all([
        listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id),
        getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id)
      ]);
      setCooperativeProposals(nextProposals);
      setSelectedCooperative(nextDetail);
      setDashboardNotice("Vote recorded.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to cast vote.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProposeP2PAgreement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !p2pBorrowerEmail.trim() || !p2pPrincipalAmount || !p2pDueAt) {
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const created = await proposeP2PAgreement(session.tokens.accessToken, {
        borrowerEmail: p2pBorrowerEmail.trim(),
        principalAmount: Number(p2pPrincipalAmount),
        interestAmount: p2pInterestAmount ? Number(p2pInterestAmount) : undefined,
        purpose: p2pPurpose.trim() || undefined,
        dueAt: new Date(p2pDueAt).toISOString(),
        borrowerPhone: p2pBorrowerPhone.trim() || undefined,
        borrowerWhatsappOptIn: p2pBorrowerWhatsappOptIn
      });
      setP2pBorrowerEmail("");
      setP2pPurpose("");
      setP2pBorrowerPhone("");
      setP2pBorrowerWhatsappOptIn(false);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setDashboardNotice(
        created.agreement.whatsappInviteSentAt
          ? "Loan agreement proposed and a WhatsApp invite was sent to the borrower."
          : "Loan agreement proposed. Awaiting the borrower's response."
      );
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to propose loan agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRespondToP2PAgreement(agreementId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await respondToP2PAgreement(session.tokens.accessToken, agreementId, status);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setDashboardNotice(status === "ACCEPTED" ? "Agreement accepted. Funds disbursed to your wallet." : "Agreement declined.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to respond to agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCancelP2PAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await cancelP2PAgreement(session.tokens.accessToken, agreementId);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setDashboardNotice("Agreement cancelled.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to cancel agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRepayP2PAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    const amount = Number(p2pRepaymentDraft[agreementId] ?? "");
    if (!amount || amount <= 0) {
      setDashboardError("Enter a valid repayment amount.");
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await repayP2PAgreement(session.tokens.accessToken, agreementId, amount);
      setP2pRepaymentDraft((current) => {
        const next = { ...current };
        delete next[agreementId];
        return next;
      });
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setDashboardNotice("Repayment recorded.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to make repayment.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onEvaluateP2PAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setActionStatus("p2p");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await evaluateP2PAgreement(session.tokens.accessToken, agreementId);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setDashboardNotice("Agreement evaluated.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to evaluate agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onLookupTradeCreditBuyer() {
    if (!session || !tcBuyerLookupEmail.trim()) {
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setTcBuyerLookupResult(null);

    try {
      setTcBuyerLookupResult(await lookupTradeCreditBuyer(session.tokens.accessToken, tcBuyerLookupEmail.trim()));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to look up buyer.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProposeTradeCreditAgreement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !tcGoodsDescription.trim() || !tcCreditAmount || !tcDueAt) {
      return;
    }
    if (!tcBuyerEmail.trim() && !tcBuyerPhone.trim()) {
      setDashboardError("Enter the buyer's phone number or Assist email.");
      return;
    }
    if (!tcBuyerEmail.trim() && tcBuyerName.trim().length < 2) {
      setDashboardError("Enter the buyer's name when creating a phone-only invite.");
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await proposeTradeCreditAgreement(session.tokens.accessToken, {
        buyerEmail: tcBuyerEmail.trim() || undefined,
        buyerName: tcBuyerName.trim() || undefined,
        goodsDescription: tcGoodsDescription.trim(),
        creditAmount: Number(tcCreditAmount),
        dueAt: new Date(tcDueAt).toISOString(),
        buyerPhone: tcBuyerPhone.trim() || undefined,
        buyerWhatsappOptIn: tcBuyerWhatsappOptIn
      });
      setTcBuyerEmail("");
      setTcBuyerName("");
      setTcGoodsDescription("");
      setTcBuyerPhone("");
      setTcBuyerWhatsappOptIn(false);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setDashboardNotice("Trade credit agreement recorded. Open Trade Credit to share a WhatsApp notice if needed.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to propose trade credit agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRespondToTradeCreditAgreement(agreementId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await respondToTradeCreditAgreement(session.tokens.accessToken, agreementId, status);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setDashboardNotice(status === "ACCEPTED" ? "Agreement accepted." : "Agreement declined.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to respond to agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCancelTradeCreditAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await cancelTradeCreditAgreement(session.tokens.accessToken, agreementId);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setDashboardNotice("Agreement cancelled.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to cancel agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRepayTradeCreditAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    const amount = Number(tcRepaymentDraft[agreementId] ?? "");
    if (!amount || amount <= 0) {
      setDashboardError("Enter a valid repayment amount.");
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await repayTradeCreditAgreement(session.tokens.accessToken, agreementId, amount);
      setTcRepaymentDraft((current) => {
        const next = { ...current };
        delete next[agreementId];
        return next;
      });
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setDashboardNotice("Repayment recorded.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to make repayment.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onEvaluateTradeCreditAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await evaluateTradeCreditAgreement(session.tokens.accessToken, agreementId);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setDashboardNotice("Agreement evaluated.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to evaluate agreement.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRefreshTradeCreditOversight(status: "ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED") {
    if (!session) {
      return;
    }

    setTcOversightFilter(status);
    setActionStatus("tradeCredit");
    setDashboardError(null);

    try {
      setTradeCreditOversight(
        await listAllTradeCreditAgreementsForOversight(session.tokens.accessToken, status === "ALL" ? undefined : status)
      );
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load trade credit oversight list.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onSendTradeCreditDueReminders() {
    if (!session) {
      return;
    }

    setActionStatus("tradeCredit");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await sendTradeCreditDueReminders(session.tokens.accessToken);
      setDashboardNotice(`Sent reminders for ${result.remindersSent} agreement(s) due soon.`);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to send due reminders.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onViewCooperativeAuditLogs() {
    if (!session || !selectedCooperative) {
      return;
    }

    setActionStatus("cooperative");
    setDashboardError(null);

    try {
      setCooperativeAuditLogs(await getCooperativeAuditLogs(session.tokens.accessToken, selectedCooperative.cooperative.id));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load cooperative audit logs.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onVerifyIdentity() {
    if (!session) {
      return;
    }

    setActionStatus("identity");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const nextIdentity = await verifyIdentity(session.tokens.accessToken);
      setIdentity(nextIdentity);
      setWallet(await getWallet(session.tokens.accessToken));
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to verify identity.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) {
      return;
    }

    setActionStatus("group");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const created = await createGroup(session.tokens.accessToken, groupForm);
      const [nextGroups, nextOverview] = await Promise.all([
        listGroups(session.tokens.accessToken),
        getAdminOverview(session.tokens.accessToken)
      ]);

      setGroups(nextGroups);
      setOverview(nextOverview);
      setSelectedMemberScore(null);
      await loadGroupWorkspace(session.tokens.accessToken, created.group.id);
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create group.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onSelectGroup(groupId: string) {
    if (!session) {
      return;
    }

    setDashboardError(null);
    setDashboardNotice(null);

    try {
      setSelectedMemberScore(null);
      await loadGroupWorkspace(session.tokens.accessToken, groupId);
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load group.");
    }
  }

  async function onViewMemberScore(userId: string, memberName: string) {
    if (!session) {
      return;
    }

    setActionStatus("score");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const score = await getUserAssistScore(session.tokens.accessToken, userId);
      setSelectedMemberScore({ memberName, score });
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load member score.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onStartGroup() {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("start");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const started = await startGroup(
        session.tokens.accessToken,
        selectedGroup.group.id,
        selectedGroup.group.payoutOrderMethod === "ADMIN_ASSIGNED" ? proposedOrderIds : undefined
      );
      const [nextGroups, nextOverview] = await Promise.all([
        listGroups(session.tokens.accessToken),
        getAdminOverview(session.tokens.accessToken)
      ]);

      setGroups(nextGroups);
      setOverview(nextOverview);
      setSelectedMemberScore(null);
      await loadGroupWorkspace(session.tokens.accessToken, started.group.id);
      setDashboardNotice("Group started and the first contribution cycle is ready for members.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to start group.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onInviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("group");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await inviteGroupMember(session.tokens.accessToken, selectedGroup.group.id, inviteEmail);
      setInviteEmail("");
      setSelectedGroup(await getGroupDetail(session.tokens.accessToken, selectedGroup.group.id));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to invite member.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onReviewJoinRequest(requestId: string, reviewStatus: "APPROVED" | "DECLINED") {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("group");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await reviewJoinRequest(session.tokens.accessToken, selectedGroup.group.id, requestId, reviewStatus);
      setSelectedGroup(await getGroupDetail(session.tokens.accessToken, selectedGroup.group.id));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to review join request.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRecordCommunityTrustSignal(targetUserId: string, signalType: "ENDORSEMENT" | "CONCERN") {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("trust");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await recordCommunityTrustSignal(
        session.tokens.accessToken,
        selectedGroup.group.id,
        targetUserId,
        signalType
      );
      const [nextDetail, nextAssistScore] = await Promise.all([
        getGroupDetail(session.tokens.accessToken, selectedGroup.group.id),
        getMyAssistScore(session.tokens.accessToken)
      ]);
      setSelectedGroup(nextDetail);
      setAssistScore(nextAssistScore);
      setDashboardNotice(
        signalType === "ENDORSEMENT" ? "Community endorsement recorded." : "Community concern recorded."
      );
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to record community trust signal.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onMarkNotificationRead(notificationId: string) {
    if (!session) {
      return;
    }

    setActionStatus("group");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await markNotificationRead(session.tokens.accessToken, notificationId);
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to mark notification read.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProcessNotificationDeliveries() {
    if (!session) {
      return;
    }

    setActionStatus("delivery");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await processNotificationDeliveries(session.tokens.accessToken);
      setDashboardNotice(
        result.reason === "PROCESSOR_BUSY"
          ? "Notification delivery processor is already running."
          : `Processed ${result.processed} delivery item(s): ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped.`
      );
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to process notification deliveries.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRetryNotificationDelivery(deliveryId: string) {
    if (!session) {
      return;
    }

    setActionStatus("delivery");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await retryNotificationDelivery(session.tokens.accessToken, deliveryId);
      setDashboardNotice("Delivery attempt queued for retry.");
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to retry notification delivery.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onPreviewNotificationTemplate() {
    if (!session) {
      return;
    }

    const variables = parseTemplateVariables();
    if (!variables) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const preview = await previewNotificationTemplate(session.tokens.accessToken, {
        channel: templateChannel,
        locale: templateLocale,
        templateKey,
        variables
      });
      setTemplatePreview(preview);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to preview notification template.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onSendNotificationTemplateTest() {
    if (!session) {
      return;
    }

    const variables = parseTemplateVariables();
    if (!variables) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await sendNotificationTemplateTest(session.tokens.accessToken, {
        channel: templateChannel,
        locale: templateLocale,
        templateKey,
        variables
      });
      setTemplatePreview({ template: result.preview });
      setTemplateTestSends(await getNotificationTemplateTestSends(session.tokens.accessToken, templateHistoryFilters()));
      setDashboardNotice("Template test notification created for the signed-in admin.");
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to send notification template test.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCreateNotificationTemplateVersion() {
    if (!session) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await createNotificationTemplateVersion(session.tokens.accessToken, {
        body: templateDraftBody,
        channel: templateChannel,
        locale: templateLocale,
        templateKey,
        title: templateDraftTitle
      });
      setTemplateVersions(await getNotificationTemplateVersions(session.tokens.accessToken, templateVersionFilters()));
      await refreshOperations(session.tokens.accessToken);
      setDashboardNotice("Template draft saved for review.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to save notification template draft.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onApproveNotificationTemplateVersion(versionId: string) {
    if (!session) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const approved = await approveNotificationTemplateVersion(session.tokens.accessToken, versionId);
      setTemplateDraftTitle(approved.version.title);
      setTemplateDraftBody(approved.version.body);
      setTemplateVersions(await getNotificationTemplateVersions(session.tokens.accessToken, templateVersionFilters()));
      await refreshOperations(session.tokens.accessToken);
      setDashboardNotice("Template version approved for live delivery.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to approve notification template version.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onReviewNotificationTemplateVersion(versionId: string) {
    if (!session) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      setTemplateVersionDiff(await getNotificationTemplateVersionDiff(session.tokens.accessToken, versionId));
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to load notification template diff.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onRestoreNotificationTemplateVersionDraft(versionId: string) {
    if (!session) {
      return;
    }

    setActionStatus("template");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const restored = await restoreNotificationTemplateVersionDraft(session.tokens.accessToken, versionId);
      setTemplateDraftTitle(restored.version.title);
      setTemplateDraftBody(restored.version.body);
      setTemplateVersions(await getNotificationTemplateVersions(session.tokens.accessToken, templateVersionFilters()));
      setTemplateVersionDiff(await getNotificationTemplateVersionDiff(session.tokens.accessToken, restored.version.id));
      await refreshOperations(session.tokens.accessToken);
      setDashboardNotice("Rollback draft created. Review it, then approve when ready.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create rollback draft.");
    } finally {
      setActionStatus("idle");
    }
  }

  function parseTemplateVariables() {
    try {
      const parsed = JSON.parse(templateVariables || "{}") as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Template variables must be a JSON object.");
      }

      return Object.entries(parsed).reduce<Record<string, string | number | boolean | null>>((result, [key, value]) => {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null) {
          result[key] = value;
          return result;
        }

        throw new Error("Template variable values must be string, number, boolean, or null.");
      }, {});
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Template variables must be valid JSON.");
      return null;
    }
  }

  async function loadGroupWorkspace(accessToken: string, groupId: string) {
    const [nextDetail, nextCycles, nextGovernance] = await Promise.all([
      getGroupDetail(accessToken, groupId),
      listGroupCycles(accessToken, groupId),
      listGovernanceProposals(accessToken, groupId)
    ]);
    setSelectedGroup(nextDetail);
    setCycles(nextCycles);
    setGovernanceProposals(nextGovernance);
    setProposedOrderIds(remainingUnscheduledMemberIds(nextDetail, nextCycles));
    return { detail: nextDetail, cycles: nextCycles, governance: nextGovernance };
  }

  async function refreshOperations(accessToken: string) {
    const [nextNotifications, nextAuditLogs, nextDeliveries, nextTemplateVersions, nextTemplateTestSends] = await Promise.all([
      getNotifications(accessToken, {
        status: notificationFilterStatus,
        type: notificationFilterType,
        take: 25
      }),
      getAuditLogs(accessToken, {
        action: auditFilterAction,
        targetType: auditFilterTargetType,
        take: 50
      }),
      getNotificationDeliveries(accessToken, {
        channel: deliveryFilterChannel,
        status: deliveryFilterStatus,
        take: 25
      }),
      getNotificationTemplateVersions(accessToken, templateVersionFilters()),
      getNotificationTemplateTestSends(accessToken, templateHistoryFilters())
    ]);
    setNotifications(nextNotifications);
    setAuditLogs(nextAuditLogs);
    setNotificationDeliveries(nextDeliveries);
    setTemplateVersions(nextTemplateVersions);
    setTemplateTestSends(nextTemplateTestSends);
  }

  function onExportAuditLogs() {
    if (!auditLogs.auditLogs.length) {
      return;
    }

    const columns = auditLogs.exportColumns.length
      ? auditLogs.exportColumns
      : ["createdAt", "action", "actorUserId", "actorName", "actorEmail", "targetType", "targetId", "metadata"];
    const rows = auditLogs.auditLogs.map((auditLog) =>
      columns.map((column) => {
        const value = auditLog[column as keyof typeof auditLog];
        const normalized = typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");
        return `"${normalized.replace(/"/g, "\"\"")}"`;
      }).join(",")
    );
    const csv = [columns.join(","), ...rows].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `assist-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function onExportTemplateTestSends() {
    if (!templateTestSends.history.length) {
      return;
    }

    const columns = templateTestSends.exportColumns.length
      ? templateTestSends.exportColumns
      : ["createdAt", "templateKey", "templateLocale", "deliveryStatus", "title", "body", "notificationId"];
    const rows = templateTestSends.history.map((item) =>
      columns.map((column) => {
        const valueByColumn: Record<string, string | null> = {
          body: item.body,
          createdAt: item.createdAt,
          deliveryStatus: item.deliveries.length
            ? item.deliveries.map((delivery) => `${delivery.channel}:${delivery.status}`).join(" / ")
            : "No attempts",
          notificationId: item.id,
          templateKey: item.templateKey,
          templateLocale: item.templateLocale,
          title: item.title
        };
        const normalized = String(valueByColumn[column] ?? "");
        return `"${normalized.replace(/"/g, "\"\"")}"`;
      }).join(",")
    );
    const csv = [columns.join(","), ...rows].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `assist-template-test-sends-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function onTemplateKeyChange(nextTemplateKey: NotificationTemplateKey) {
    setTemplateKey(nextTemplateKey);
    const template = templateCatalog?.templates.find((entry) => entry.key === nextTemplateKey);
    if (template) {
      setTemplateVariables(JSON.stringify(template.sampleVariables, null, 2));
      if (!template.supportedChannels.includes(templateChannel)) {
        setTemplateChannel(template.supportedChannels[0] ?? "IN_APP");
      }
    }
    setTemplateDraftTitle(nextTemplateKey.replace(/_/g, " ").toLowerCase());
    setTemplateDraftBody("");
    setTemplateVersionDiff(null);
    setTemplatePreview(null);
  }

  const selectedTemplateCatalogEntry = templateCatalog?.templates.find((entry) => entry.key === templateKey) ?? null;

  async function onPayContribution(cycleId: string) {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("cycle");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await payContribution(session.tokens.accessToken, cycleId);
      const [nextCycles, nextAssistScore] = await Promise.all([
        listGroupCycles(session.tokens.accessToken, selectedGroup.group.id),
        getMyAssistScore(session.tokens.accessToken)
      ]);
      setCycles(nextCycles);
      setAssistScore(nextAssistScore);
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to pay contribution.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onProcessPayout(cycleId: string) {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("payout");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const payout = await processPayout(session.tokens.accessToken, cycleId);
      const [nextCycles, nextOverview] = await Promise.all([
        listGroupCycles(session.tokens.accessToken, selectedGroup.group.id),
        getAdminOverview(session.tokens.accessToken)
      ]);
      setCycles(nextCycles);
      setOverview(nextOverview);
      setProposedOrderIds(remainingUnscheduledMemberIds(selectedGroup, nextCycles));
      setDashboardNotice(
        payout.nextCycle
          ? `Payout ${payout.payout.status.toLowerCase()} for NGN ${payout.payout.amount.toLocaleString()}. Cycle ${payout.nextCycle.cycleNumber} is now collecting.`
          : `Payout ${payout.payout.status.toLowerCase()} for NGN ${payout.payout.amount.toLocaleString()}. Group cycle is complete.`
      );
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to process payout.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onEvaluateCycle(cycleId: string) {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("evaluate");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const evaluation = await evaluateCycle(session.tokens.accessToken, cycleId);
      const [nextCycles, nextAssistScore] = await Promise.all([
        listGroupCycles(session.tokens.accessToken, selectedGroup.group.id),
        getMyAssistScore(session.tokens.accessToken)
      ]);
      setCycles(nextCycles);
      setAssistScore(nextAssistScore);
      setDashboardNotice(
        evaluation.recordedEvents.length
          ? `${evaluation.recordedEvents.length} ATS default event(s) recorded.`
          : "Cycle status evaluated."
      );
      await refreshOperations(session.tokens.accessToken);
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to evaluate cycle.");
    } finally {
      setActionStatus("idle");
    }
  }

  function onMoveProposedMember(userId: string, direction: "up" | "down") {
    setProposedOrderIds((current) => {
      const index = current.indexOf(userId);
      const swapWith = direction === "up" ? index - 1 : index + 1;
      if (index === -1 || swapWith < 0 || swapWith >= current.length) {
        return current;
      }

      const next = [...current];
      [next[index], next[swapWith]] = [next[swapWith], next[index]];
      return next;
    });
  }

  async function onCreateGovernanceProposal() {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("governance");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await createGovernanceProposal(session.tokens.accessToken, selectedGroup.group.id, proposedOrderIds);
      setGovernanceProposals(await listGovernanceProposals(session.tokens.accessToken, selectedGroup.group.id));
      setDashboardNotice("Governance proposal opened for voting.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create governance proposal.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCreateMemberExitProposal() {
    if (!session || !selectedGroup || !exitTargetUserId) {
      return;
    }

    setActionStatus("governance");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await createMemberExitProposal(session.tokens.accessToken, selectedGroup.group.id, exitTargetUserId, exitReason);
      setGovernanceProposals(await listGovernanceProposals(session.tokens.accessToken, selectedGroup.group.id));
      setCycles(await listGroupCycles(session.tokens.accessToken, selectedGroup.group.id));
      setExitTargetUserId("");
      setExitReason("");
      setDashboardNotice("Exceptional exit proposal opened for voting. The current cycle is paused until the vote resolves.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to create exceptional exit proposal.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onCastGovernanceVote(proposalId: string, vote: "APPROVE" | "REJECT") {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("governance");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      const result = await castGovernanceVote(session.tokens.accessToken, proposalId, vote);
      setGovernanceProposals(await listGovernanceProposals(session.tokens.accessToken, selectedGroup.group.id));
      if (result.proposal.state !== "OPEN") {
        const [nextDetail, nextCycles] = await Promise.all([
          getGroupDetail(session.tokens.accessToken, selectedGroup.group.id),
          listGroupCycles(session.tokens.accessToken, selectedGroup.group.id)
        ]);
        setSelectedGroup(nextDetail);
        setCycles(nextCycles);
        setProposedOrderIds(remainingUnscheduledMemberIds(nextDetail, nextCycles));
        setDashboardNotice(`Proposal ${result.proposal.state.toLowerCase()}.`);
      }
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to cast governance vote.");
    } finally {
      setActionStatus("idle");
    }
  }

  async function onExtendGovernanceVoting(proposalId: string) {
    if (!session || !selectedGroup) {
      return;
    }

    setActionStatus("governance");
    setDashboardError(null);
    setDashboardNotice(null);

    try {
      await extendGovernanceVoting(session.tokens.accessToken, proposalId);
      setGovernanceProposals(await listGovernanceProposals(session.tokens.accessToken, selectedGroup.group.id));
      setDashboardNotice("Voting window extended by 24 hours.");
    } catch (caught) {
      setDashboardError(caught instanceof Error ? caught.message : "Unable to extend governance voting.");
    } finally {
      setActionStatus("idle");
    }
  }

  function onSignOut() {
    setSession(null);
    setOverview(null);
    setAssistScore(null);
    setAuditLogs({ auditLogs: [], exportColumns: [] });
    setNotifications({ notifications: [], unreadCount: 0 });
    setNotificationDeliveries({
      deliveries: [],
      metrics: {
        queued: 0,
        skipped: 0,
        sent: 0,
        failed: 0,
        total: 0
      }
    });
    setTemplateCatalog(null);
    setTemplateVersions({ versions: [] });
    setTemplateTestSends({ exportColumns: [], history: [], notifications: [] });
    setWallet(null);
    setIdentity(null);
    setGroups({ groups: [] });
    setSelectedGroup(null);
    setSelectedMemberScore(null);
    setCycles({ cycles: [] });
    setDashboardError(null);
    setDashboardNotice(null);
  }

  if (session) {
    const activeWallet = wallet?.wallet ?? null;
    const canStartSelectedGroup = Boolean(
      selectedGroup &&
        selectedGroup.group.status === "OPEN" &&
        selectedGroup.members.length >= 2 &&
        selectedGroup.currentUser.isMember
    );
    const groupStartReadiness = getGroupStartReadiness(selectedGroup);
    const cycleReadiness = getAdminCycleReadiness(selectedGroup, cycles.cycles.length);
    const filteredGroups = groups.groups.filter((group) => {
      const matchesSearch =
        !groupSearch.trim() ||
        group.name.toLowerCase().includes(groupSearch.trim().toLowerCase()) ||
        group.trustTier.toLowerCase().includes(groupSearch.trim().toLowerCase());
      const matchesFrequency = groupFrequencyFilter === "ALL" || group.contributionFrequency === groupFrequencyFilter;
      const matchesTrustTier = groupTrustTierFilter === "ALL" || group.trustTier === groupTrustTierFilter;
      return matchesSearch && matchesFrequency && matchesTrustTier;
    });
    const dashboardScore = assistScore?.score.score ?? null;
    const dashboardScoreProgress = Math.max(0, Math.min(100, ((dashboardScore ?? 0) / 1000) * 100));
    const dashboardTier = verificationTierLabel(assistScore?.score.verificationLevel ?? session.user.verificationLevel);
    const dashboardActiveGroups = groups.groups.filter((group) => group.status === "ACTIVE");
    const dashboardPreviewGroups = (dashboardActiveGroups.length ? dashboardActiveGroups : groups.groups).slice(0, 2);
    const dashboardPendingNotifications = notifications.notifications.filter((notification) => !notification.readAt).slice(0, 2);
    const pendingObligationCount = notifications.unreadCount + (identity?.verification.identityVerified ? 0 : 1);

    return (
      <section className="app-shell">
        <aside className="app-sidebar" aria-label="Workspace navigation">
          <div className="brand-block">
            <span className="brand-mark">A</span>
            <span>
              <strong>Assist</strong>
              <small>Secure Infrastructure</small>
            </span>
          </div>
          <nav className="app-nav">
            {webNavSections.map((section) => (
              <div className="app-nav-section" key={section.label}>
                <span className="app-nav-section-label">{section.label}</span>
                {section.pages.map((pageId) => {
                  const page = webPages.find((entry) => entry.id === pageId);
                  if (!page) {
                    return null;
                  }
                  return (
                    <button
                      aria-current={activePage === page.id ? "page" : undefined}
                      className={activePage === page.id ? "app-nav-item active" : "app-nav-item"}
                      key={page.id}
                      onClick={() => setActivePage(page.id)}
                      type="button"
                    >
                      <span className="nav-symbol">{page.label.slice(0, 1)}</span>
                      <span className="nav-label">{section.label} / {page.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="sidebar-user">
            <span className="metric-label">Signed in</span>
            <strong>{session.user.firstName} {session.user.lastName}</strong>
            <small>{session.user.role}</small>
          </div>
        </aside>
        <div className="app-main">
          <div className="section-header app-header">
            <div>
              <p className="eyebrow">Assist Web</p>
              <h1>{webPages.find((page) => page.id === activePage)?.label ?? "Admin dashboard"}</h1>
            </div>
            <button
              className="ghost-button"
              type="button"
              onClick={onSignOut}
            >
              Sign out
            </button>
          </div>
          {activePage === "overview" ? (
            <>
        {session.user.role === "GROUP_ADMIN" ? (
        <section className="secure-dashboard business-overview">
          <div className="business-alert">
            <span>!</span>
            <div>
              <strong>Action Required: {session.user.firstName} Solutions</strong>
              <small>Verification pending. Complete KYC to increase your trade limits.</small>
            </div>
            <button className="primary-button" onClick={() => setActivePage("trust")} type="button">Verify now</button>
          </div>
          <div className="business-kpi-grid">
            <article className="business-kpi-card strong">
              <span className="metric-label">Total receivables</span>
              <strong>NGN 12.8M</strong>
              <small className="business-positive">+12% vs LY</small>
              <div className="business-bars">
                {[34, 42, 64, 48, 72].map((height, index) => <span key={index} style={{ height }} />)}
              </div>
            </article>
            <article className="business-kpi-card gold">
              <span className="metric-label">Active agreements</span>
              <strong>42</strong>
              <small>8 expiring soon</small>
            </article>
            <article className="business-kpi-card blue">
              <span className="metric-label">Monthly credit volume</span>
              <strong>NGN 4.2M</strong>
              <small>Tier {dashboardScoreProgress >= 75 ? 2 : 1}</small>
            </article>
          </div>
          <section className="business-section">
            <h3>Quick Actions</h3>
            <div className="business-action-row">
              <button className="dashboard-action primary" onClick={() => setActivePage("ops")} type="button">Send Invoice</button>
              <button className="dashboard-action" onClick={() => setActivePage("groups")} type="button">New Trade Agreement</button>
              <button className="dashboard-action cool" onClick={() => setActivePage("trustSearch")} type="button">Customer Trust Search</button>
            </div>
          </section>
          <section className="business-section">
            <div className="dashboard-section-head">
              <h3>Recent Transactions</h3>
              <button className="text-button" onClick={() => setActivePage("money")} type="button">View all</button>
            </div>
            <div className="obligation-list">
              {[
                ["Invoice #8821 to Aliko Wholesales", "Sent via WhatsApp - 2h ago", "NGN 245,000", "PENDING"],
                ["Invoice #8820 to Gbagada Logistics", "Sent via Email - 5h ago", "NGN 1,120,000", "PAID"],
                ["Invoice #8819 to Maryam & Sons", "Sent via WhatsApp - Yesterday", "NGN 45,000", "PAID"]
              ].map(([title, meta, amount, status]) => (
                <div className="obligation-row business-transaction-row" key={title}>
                  <span className="obligation-icon">#</span>
                  <span>
                    <strong>{title}</strong>
                    <small>{meta}</small>
                  </span>
                  <span>
                    <strong>{amount}</strong>
                    <small className={`status-pill ${statusPillClass(status)}`}>{status}</small>
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section className="business-growth-panel">
            <div>
              <h3>Institutional Growth Toolset</h3>
              <p>Leverage transaction history to build a trust score that unlocks lower interest trade agreements and higher institutional credit lines.</p>
            </div>
            <div className="growth-level-card">
              <span className="metric-label">Your level</span>
              <strong>Tier 2</strong>
              <div className="group-progress-track"><span style={{ width: `${Math.max(10, dashboardScoreProgress || 75)}%` }} /></div>
              <small>{dashboardScore ?? 750} Trust Profile points</small>
            </div>
          </section>
        </section>
        ) : session.user.role === "COOPERATIVE_ADMIN" ? (
        <section className="secure-dashboard business-overview">
          <div className="secure-dashboard-title">
            <div>
              <h2>Cooperative Dashboard</h2>
              <p>Manage contribution circles, member transparency, governance votes, and payout readiness.</p>
            </div>
            <div className="dashboard-user-chip">
              <span>{groups.groups.reduce((sum, group) => sum + group.memberCount, 0)}</span>
              <strong>Members</strong>
            </div>
          </div>
          <div className="business-kpi-grid">
            <article className="business-kpi-card strong">
              <span className="metric-label">Active circles</span>
              <strong>{dashboardActiveGroups.length}</strong>
              <small>Contribution groups currently running</small>
            </article>
            <article className="business-kpi-card blue">
              <span className="metric-label">Managed groups</span>
              <strong>{groups.groups.length}</strong>
              <small>Across cooperative workspaces</small>
            </article>
            <article className="business-kpi-card gold">
              <span className="metric-label">Governance queue</span>
              <strong>{governanceProposals.proposals.length}</strong>
              <small>Votes and proposals</small>
            </article>
          </div>
          <section className="active-groups-panel">
            <div className="dashboard-section-head">
              <h3>Contribution Circles</h3>
              <button className="text-button" onClick={() => setActivePage("groups")} type="button">Open circles</button>
            </div>
            <div className="dashboard-group-grid">
              {dashboardPreviewGroups.map((group) => (
                <article className="dashboard-group-card" key={group.id}>
                  <div className="dashboard-group-title">
                    <span>
                      <strong>{group.name}</strong>
                      <small>{group.memberCount}/{group.memberCap} members</small>
                    </span>
                    <span className={`status-pill ${statusPillClass(group.status)}`}>{group.status}</span>
                  </div>
                  <div className="group-progress-track">
                    <span style={{ width: `${group.memberCap == null ? 0 : Math.max(8, Math.min(100, (group.memberCount / group.memberCap) * 100))}%` }} />
                  </div>
                  <strong>NGN {group.contributionAmount.toLocaleString()} / {frequencySuffix(group.contributionFrequency)}</strong>
                </article>
              ))}
              <button className="create-group-tile" onClick={() => setActivePage("cooperatives")} type="button">
                <span>+</span>
                <strong>Create Cooperative Circle</strong>
              </button>
            </div>
          </section>
        </section>
        ) : (
        <section className="secure-dashboard">
          <div className="secure-dashboard-title">
            <div>
              <h2>Secure Dashboard</h2>
              <p>Welcome back. Your financial trust standing is verified and secure.</p>
            </div>
            <div className="dashboard-user-chip">
              <span>{notifications.unreadCount}</span>
              <strong>{session.user.firstName}</strong>
            </div>
          </div>

          <div className="dashboard-spotlight">
            <section className="trust-foundation-card">
              <div
                className="score-ring"
                style={{ background: `conic-gradient(var(--primary) ${dashboardScoreProgress * 3.6}deg, var(--surface-container-high) 0deg)` }}
              >
                <div>
                  <strong>{dashboardScore ?? "--"}</strong>
                  <small>ATS points</small>
                </div>
              </div>
              <div className="trust-foundation-copy">
                <span className="tier-badge">Level {assistScore?.score.verificationLevel ?? session.user.verificationLevel} - {dashboardTier}</span>
                <h3>Trust Tier: {dashboardTier}</h3>
                <p>
                  {overview?.message ?? "Your account meets current contribution and identity security requirements."}
                </p>
                <div className="trust-checks">
                  <span>{session.user.phoneVerified ? "Phone verified" : "Phone pending"}</span>
                  <span>{session.user.emailVerified ? "Email linked" : "Email pending"}</span>
                  <span>{assistScore?.score.confidence ?? "Score loading"}</span>
                </div>
              </div>
            </section>

            <div className="dashboard-actions-stack" aria-label="Primary dashboard actions">
              <button className="dashboard-action primary" onClick={() => setActivePage("groups")} type="button">
                <span className="action-icon">+</span>
                <span>Join Group</span>
                <strong>-&gt;</strong>
              </button>
              <button className="dashboard-action" onClick={() => setActivePage("money")} type="button">
                <span className="action-icon">^</span>
                <span>Verify Next Level</span>
                <strong>-&gt;</strong>
              </button>
              <button className="dashboard-action cool" onClick={() => setActivePage("security")} type="button">
                <span className="action-icon">[]</span>
                <span>Track Obligations</span>
                <strong>-&gt;</strong>
              </button>
            </div>
          </div>

          <section className="active-groups-panel">
            <div className="dashboard-section-head">
              <h3>My Active Groups</h3>
              <button className="text-button" onClick={() => setActivePage("groups")} type="button">View All Groups</button>
            </div>
            <div className="dashboard-group-grid">
              {dashboardPreviewGroups.map((group) => (
                <article className="dashboard-group-card" key={group.id}>
                  <div className="dashboard-group-title">
                    <span>
                      <strong>{group.name}</strong>
                      <small>ID: {group.id.slice(0, 12)}</small>
                    </span>
                    <span className={`status-pill ${statusPillClass(group.status)}`}>{group.status}</span>
                  </div>
                  <div className="group-progress-track">
                    <span style={{ width: `${group.memberCap == null ? 0 : Math.max(8, Math.min(100, (group.memberCount / group.memberCap) * 100))}%` }} />
                  </div>
                  <div className="group-card-foot">
                    <span>
                      <small>Contribution</small>
                      <strong>NGN {group.contributionAmount.toLocaleString()}</strong>
                    </span>
                    <span>
                      <small>{frequencySuffix(group.contributionFrequency)}</small>
                      <strong>{group.memberCount}/{group.memberCap}</strong>
                    </span>
                  </div>
                </article>
              ))}
              <button className="create-group-tile" onClick={() => setActivePage("groups")} type="button">
                <span>+</span>
                <strong>Create New Group</strong>
              </button>
            </div>
          </section>

          <section className="pending-obligations-panel">
            <div className="dashboard-section-head">
              <h3>Pending Obligations</h3>
              <span>{pendingObligationCount ? "Due this week" : "Clear"}</span>
            </div>
            <div className="obligation-list">
              {!identity?.verification.identityVerified ? (
                <div className="obligation-row">
                  <span className="obligation-icon">!</span>
                  <span>
                    <strong>Trust Verification Level 2</strong>
                    <small>Complete identity and financial verification.</small>
                  </span>
                  <button className="text-button" onClick={() => setActivePage("money")} type="button">Complete</button>
                </div>
              ) : null}
              {dashboardPendingNotifications.map((notification) => (
                <div className="obligation-row" key={notification.id}>
                  <span className="obligation-icon">i</span>
                  <span>
                    <strong>{notification.title}</strong>
                    <small>{notification.type}</small>
                  </span>
                  <button className="text-button" onClick={() => onMarkNotificationRead(notification.id)} type="button">
                    Mark read
                  </button>
                </div>
              ))}
              {!pendingObligationCount ? <div className="wallet-empty-state">You are clear for this week.</div> : null}
            </div>
          </section>
        </section>
        )}
            </>
          ) : null}
        {assistScore ? (
          activePage === "trust" ? (
          <section className="ats-panel">
            <div className="trust-hero-row">
              <div className="trust-score-hero">
                <div className="trust-tier-badge-row">
                  <span className="trust-tier-dot" />
                  <span>{verificationTierLabel(assistScore.score.verificationLevel)}</span>
                </div>
                <div className="trust-gauge-circle">
                  <strong>{assistScore.score.score}</strong>
                  <small>points</small>
                </div>
                <span className="trust-gauge-caption">Financial Trust</span>
                <span className="status-pill completed">{assistScore.score.confidence} confidence</span>
              </div>
              <div className="trust-breakdown-card">
                <h3>Financial Trust Breakdown</h3>
                <div className="trust-breakdown-grid">
                  {[
                    { label: "Identity Verification", value: assistScore.score.components.identityWallet, max: 150 },
                    { label: "Payment & Deal History", value: assistScore.score.components.contributionReliability, max: 320 },
                    { label: "Community Participation", value: assistScore.score.components.communityTrust, max: 110 },
                    { label: "Platform Activity", value: assistScore.score.components.tenureDepth, max: 70 },
                    { label: "Bank Connection", value: assistScore.score.components.financialStability, max: 50 }
                  ].map((item) => (
                    <div className="trust-breakdown-item" key={item.label}>
                      <span>{item.label}</span>
                      <strong>{item.value}</strong>
                      <div className="trust-breakdown-track">
                        <div
                          className="trust-breakdown-fill"
                          style={{ width: `${Math.max(0, Math.min(100, (item.value / item.max) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="privacy-card">
              <div className="privacy-icon-badge">i</div>
              <div>
                <h4>Privacy Assurance</h4>
                <p>Assist never stores raw NIN, BVN, or document images — only the derived verification result.</p>
              </div>
            </div>
            <div>
              <p className="metric-label">Verification Framework</p>
              <div className="verification-grid">
                {verificationTierOrderWeb.map((tier, index) => {
                  const currentIndex = verificationTierOrderWeb.indexOf(assistScore.score.verificationLevel);
                  const isCompleted = index < currentIndex;
                  const isActive = index === currentIndex;
                  const isLocked = index > currentIndex;
                  const copy = verificationTierCopyWeb[tier];
                  return (
                    <div
                      className={`verification-tier-card${isActive ? " active" : ""}${isLocked ? " locked" : ""}`}
                      key={tier}
                    >
                      <span className="verification-tier-level">Level {index}</span>
                      <span className="verification-tier-name">{copy.label}</span>
                      <p className="verification-tier-description">{copy.description}</p>
                      <span
                        className={`verification-tier-status${isCompleted ? " completed" : ""}${isLocked ? " locked" : ""}`}
                      >
                        {isCompleted ? "Completed" : isActive ? "Current tier" : "Locked"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="event-strip">
              {assistScore.events.slice(0, 3).map((event) => (
                <span key={event.id}>
                  <strong>{atsEventLabel(event.eventType)}</strong>
                  <small>{atsEventPoints(event.eventType, event.points) > 0 ? `+${atsEventPoints(event.eventType, event.points)}` : atsEventPoints(event.eventType, event.points)}</small>
                </span>
              ))}
            </div>
          </section>
          ) : null
        ) : activePage === "trust" ? (
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Trust Profile</p>
              <h2>Score unavailable</h2>
            </div>
            <p className="dashboard-note">Complete onboarding and refresh the dashboard to load the Trust Profile.</p>
          </section>
        ) : null}
        {activePage === "trustSearch" ? (
          <section className="trust-search-page">
            <div className="search-hero">
              <div>
                <p className="eyebrow">Trust Search</p>
                <h2>Find a customer trust profile</h2>
                <p>Public search shows trust tier and verification posture. Granular ATS event history stays private.</p>
              </div>
              <span className="status-pill completed">Authenticated</span>
            </div>
            <div className="search-panel">
              <label>
                <span>Enter email, name, @username, or phone</span>
                <input
                  onChange={(event) => setTcBuyerLookupEmail(event.target.value)}
                  placeholder="buyer@assist.local"
                  value={tcBuyerLookupEmail}
                />
              </label>
              <div className="filter-chip-row">
                <button className="filter-chip active" type="button">All</button>
                <button className="filter-chip" type="button">Verified</button>
                <button className="filter-chip" type="button">Business</button>
              </div>
              <button
                className="primary-button"
                disabled={actionStatus !== "idle" || !tcBuyerLookupEmail.trim()}
                onClick={onLookupTradeCreditBuyer}
                type="button"
              >
                Search
              </button>
            </div>
            {tcBuyerLookupResult ? (
              <div className="trust-result-card">
                <div>
                  <p className="metric-label">Search Result</p>
                  <h3>{tcBuyerLookupResult.buyerName}</h3>
                  <span className="status-pill completed">{verificationTierLabel(tcBuyerLookupResult.verificationLevel)}</span>
                </div>
                <div className="trust-mini-score">
                  <span className="metric-label">Score</span>
                  <strong>{tcBuyerLookupResult.assistScore}</strong>
                  <small>{tcBuyerLookupResult.confidence} confidence</small>
                </div>
              </div>
            ) : (
              <div className="wallet-empty-state">
                Recent searches and richer public profile cards will appear here once a matching Assist user is found.
              </div>
            )}
            <p className="privacy-footnote">
              Public search does not expose raw NIN, BVN, document images, detailed repayment history, or peer-signal events.
            </p>
          </section>
        ) : null}
        {activePage === "security" ? (
          <section className="security-page">
            <div className="security-hero">
              <div>
                <p className="eyebrow">Security Dashboard</p>
                <h2>3 Active Connections</h2>
                <p>Monitor authorized entities, privacy guard signals, and recent access activity.</p>
              </div>
              <div className="security-pulse">
                <span className="metric-label">Security Pulse</span>
                <strong>Good</strong>
                <small>{auditLogs.auditLogs.length} recent audit events</small>
              </div>
            </div>
            <div className="security-grid">
              <section className="workflow-panel">
                <div className="cycle-header">
                  <span>
                    <p className="metric-label">Authorized Entities</p>
                    <h2>2 connected</h2>
                  </span>
                  <button className="ghost-button small-button" type="button">Authorize New Entity</button>
                </div>
                {[
                  { name: "Assist Cooperative Admin", access: "Full Trust Profile", status: "ACTIVE" },
                  { name: "Trade Credit Supplier", access: "Verification Only", status: "ACTIVE" }
                ].map((entity) => (
                  <div className="security-entity" key={entity.name}>
                    <span>
                      <strong>{entity.name}</strong>
                      <small>Access: {entity.access}</small>
                    </span>
                    <button className="danger-button" type="button">Revoke Access</button>
                  </div>
                ))}
              </section>
              <section className="workflow-panel">
                <div>
                  <p className="metric-label">Privacy Guard Alert</p>
                  <h2>{notifications.unreadCount ? "Review required" : "No active alerts"}</h2>
                </div>
                <div className="ops-list">
                  {auditLogs.auditLogs.slice(0, 4).map((log) => (
                    <div className="ops-row" key={log.id}>
                      <span>
                        <strong>{log.action}</strong>
                        <small>{log.actorEmail ?? log.actorName ?? "System"} / {new Date(log.createdAt).toLocaleString()}</small>
                      </span>
                    </div>
                  ))}
                  {!auditLogs.auditLogs.length ? <div className="wallet-empty-state">No recent security events.</div> : null}
                </div>
                <button className="ghost-button" onClick={() => setActivePage("ops")} type="button">
                  Security Logs
                </button>
              </section>
            </div>
          </section>
        ) : null}
        {activePage === "ops" ? (
        <div className="operations-grid">
          <section className="workflow-panel">
            <div className="cycle-header">
              <span>
                <p className="metric-label">Notifications</p>
                <h2>{notifications.unreadCount} unread</h2>
              </span>
              <div className="cycle-actions">
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={() => refreshOperations(session.tokens.accessToken)}
                  type="button"
                >
                  Refresh
                </button>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onProcessNotificationDeliveries}
                  type="button"
                >
                  Process
                </button>
              </div>
            </div>
            <div className="form-row">
              <label>
                Type
                <select
                  value={notificationFilterType}
                  onChange={(event) =>
                    setNotificationFilterType(event.target.value as NotificationType | "ALL")
                  }
                >
                  <option value="ALL">All types</option>
                  {notificationTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={notificationFilterStatus}
                  onChange={(event) =>
                    setNotificationFilterStatus(event.target.value as "ALL" | "READ" | "UNREAD")
                  }
                >
                  <option value="ALL">All status</option>
                  <option value="UNREAD">Unread</option>
                  <option value="READ">Read</option>
                </select>
              </label>
            </div>
            <div className="ops-list">
              {notifications.notifications.slice(0, 4).map((notification) => (
                <div className="ops-row" key={notification.id}>
                  <span>
                    <strong>{notification.title}</strong>
                    <small>{notification.type} / {notification.readAt ? "Read" : "Unread"}</small>
                    <small>
                      Delivery:{" "}
                      {notification.deliveries.length
                        ? notification.deliveries
                            .map((delivery) => `${delivery.channel}:${delivery.status}`)
                            .join(" / ")
                        : "No attempts"}
                    </small>
                  </span>
                  {!notification.readAt ? (
                    <button
                      className="ghost-button small-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onMarkNotificationRead(notification.id)}
                      type="button"
                    >
                      Read
                    </button>
                  ) : null}
                </div>
              ))}
              {!notifications.notifications.length ? <strong>0</strong> : null}
            </div>
          </section>
          <section className="workflow-panel">
            <div className="cycle-header">
              <span>
                <p className="metric-label">Audit trail</p>
                <h2>{auditLogs.auditLogs.length} recent</h2>
              </span>
              <button
                className="ghost-button small-button"
                disabled={actionStatus !== "idle"}
                onClick={() => refreshOperations(session.tokens.accessToken)}
                type="button"
              >
                Apply
              </button>
              <button
                className="ghost-button small-button"
                disabled={!auditLogs.auditLogs.length}
                onClick={onExportAuditLogs}
                type="button"
              >
                Export
              </button>
            </div>
            <div className="form-row">
              <label>
                Action
                <select
                  value={auditFilterAction}
                  onChange={(event) => setAuditFilterAction(event.target.value as AuditAction | "ALL")}
                >
                  <option value="ALL">All actions</option>
                  {auditActions.map((action) => (
                    <option key={action} value={action}>
                      {action}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Target type
                <input
                  placeholder="GROUP, USER, CYCLE"
                  value={auditFilterTargetType}
                  onChange={(event) => setAuditFilterTargetType(event.target.value)}
                />
              </label>
            </div>
            <div className="ops-list">
              {auditLogs.auditLogs.slice(0, 4).map((auditLog) => (
                <div className="ops-row" key={auditLog.id}>
                  <span>
                    <strong>{auditLog.action}</strong>
                    <small>
                      {auditLog.targetType}{auditLog.targetId ? ` / ${auditLog.targetId.slice(0, 8)}` : ""}
                    </small>
                    <small>
                      {auditLog.actorEmail ?? auditLog.actorName ?? "System"} / {new Date(auditLog.createdAt).toLocaleString()}
                    </small>
                  </span>
                </div>
              ))}
              {!auditLogs.auditLogs.length ? <strong>0</strong> : null}
            </div>
          </section>
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Reports &amp; compliance</p>
              <h2>File a report</h2>
            </div>
            <form className="inline-form" onSubmit={onFileReport}>
              <label>
                <span>Category</span>
                <select onChange={(event) => setReportCategory(event.target.value as ReportCategory)} value={reportCategory}>
                  {reportCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Description</span>
                <textarea
                  minLength={10}
                  onChange={(event) => setReportDescription(event.target.value)}
                  placeholder="Describe what happened (at least 10 characters)"
                  required
                  rows={3}
                  value={reportDescription}
                />
              </label>
              <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                File report
              </button>
            </form>
            <div className="mini-section">
              <p className="metric-label">My reports</p>
              <div className="status-list compact">
                {myReports.reports.map((report) => (
                  <div key={report.id}>
                    <span>
                      <strong>{report.category}</strong>
                      <small> &middot; {report.description}</small>
                      {report.resolutionNotes ? <small> &middot; Resolution: {report.resolutionNotes}</small> : null}
                    </span>
                    <span className={`status-pill ${statusPillClass(report.status)}`}>{report.status}</span>
                  </div>
                ))}
                {!myReports.reports.length ? <div className="wallet-empty-state">No reports filed yet.</div> : null}
              </div>
            </div>
          </section>
          {session.user.role === "PLATFORM_ADMIN" ? (
            <section className="workflow-panel">
              <div>
                <p className="metric-label">Cooperative oversight (platform admin)</p>
                <h2>{cooperativeOversight.cooperatives.length} cooperatives</h2>
              </div>
              <div className="status-list compact">
                {cooperativeOversight.cooperatives.map((entry) => (
                  <div key={entry.cooperative.id}>
                    <span>
                      <strong>{entry.cooperative.name}</strong>
                      <small>
                        {" "}
                        &middot; {entry.summary.activeGroups}/{entry.summary.totalGroups} active groups &middot;{" "}
                        {entry.summary.activeCycles} active cycles
                      </small>
                      <small>
                        {" "}
                        &middot; NGN {entry.summary.totalCollected.toLocaleString()} collected &middot; NGN{" "}
                        {entry.summary.totalPaidOut.toLocaleString()} paid out
                      </small>
                    </span>
                    <span className={`status-pill ${statusPillClass(entry.cooperative.verificationStatus)}`}>
                      {entry.cooperative.verificationStatus}
                    </span>
                  </div>
                ))}
                {!cooperativeOversight.cooperatives.length ? (
                  <div className="wallet-empty-state">No cooperatives exist yet.</div>
                ) : null}
              </div>
            </section>
          ) : null}
          {session.user.role === "PLATFORM_ADMIN" ? (
            <section className="workflow-panel">
              <div className="cycle-header">
                <span>
                  <p className="metric-label">P2P loans oversight (platform admin)</p>
                  <h2>{p2pOversight.agreements.length} shown</h2>
                  <small>
                    {p2pOversight.summary.activeCount} active (NGN {p2pOversight.summary.activeOutstanding.toLocaleString()}{" "}
                    outstanding) &middot; {p2pOversight.summary.defaultedCount} defaulted (NGN{" "}
                    {p2pOversight.summary.defaultedOutstanding.toLocaleString()} outstanding)
                  </small>
                </span>
                <select
                  onChange={(event) => onRefreshP2pOversight(event.target.value as "ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED")}
                  value={p2pOversightFilter}
                >
                  <option value="ALL">All</option>
                  <option value="ACTIVE">Active</option>
                  <option value="DEFAULTED">Defaulted</option>
                  <option value="COMPLETED">Completed</option>
                </select>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onSendP2pDueReminders}
                  type="button"
                >
                  Send due reminders
                </button>
              </div>
              <div className="status-list compact">
                {p2pOversight.agreements.map((agreement) => (
                  <div key={agreement.id}>
                    <span>
                      <strong>
                        {agreement.lenderName} &rarr; {agreement.borrowerName}
                      </strong>
                      <small>
                        {" "}
                        &middot; NGN {agreement.principalAmount.toLocaleString()} principal &middot; NGN{" "}
                        {agreement.outstanding.toLocaleString()} outstanding &middot; Due{" "}
                        {new Date(agreement.dueAt).toLocaleDateString()}
                      </small>
                    </span>
                    <span className={`status-pill ${statusPillClass(agreement.status)}`}>{agreement.status}</span>
                  </div>
                ))}
                {!p2pOversight.agreements.length ? (
                  <div className="wallet-empty-state">No P2P agreements match this filter.</div>
                ) : null}
              </div>
            </section>
          ) : null}
          {session.user.role === "PLATFORM_ADMIN" ? (
            <section className="workflow-panel">
              <div className="cycle-header">
                <span>
                  <p className="metric-label">Trade credit oversight (platform admin)</p>
                  <h2>{tradeCreditOversight.agreements.length} shown</h2>
                  <small>
                    {tradeCreditOversight.summary.activeCount} active (NGN{" "}
                    {tradeCreditOversight.summary.activeOutstanding.toLocaleString()} outstanding) &middot;{" "}
                    {tradeCreditOversight.summary.defaultedCount} defaulted (NGN{" "}
                    {tradeCreditOversight.summary.defaultedOutstanding.toLocaleString()} outstanding)
                  </small>
                </span>
                <select
                  onChange={(event) =>
                    onRefreshTradeCreditOversight(event.target.value as "ALL" | "ACTIVE" | "DEFAULTED" | "COMPLETED")
                  }
                  value={tcOversightFilter}
                >
                  <option value="ALL">All</option>
                  <option value="ACTIVE">Active</option>
                  <option value="DEFAULTED">Defaulted</option>
                  <option value="COMPLETED">Completed</option>
                </select>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onSendTradeCreditDueReminders}
                  type="button"
                >
                  Send due reminders
                </button>
              </div>
              <div className="status-list compact">
                {tradeCreditOversight.agreements.map((agreement) => (
                  <div key={agreement.id}>
                    <span>
                      <strong>
                        {agreement.supplierName} &rarr; {agreement.buyerName}
                      </strong>
                      <small>
                        {" "}
                        &middot; {agreement.goodsDescription} &middot; NGN {agreement.creditAmount.toLocaleString()} credit{" "}
                        &middot; NGN {agreement.outstanding.toLocaleString()} outstanding &middot; Due{" "}
                        {new Date(agreement.dueAt).toLocaleDateString()}
                      </small>
                    </span>
                    <span className={`status-pill ${statusPillClass(agreement.status)}`}>{agreement.status}</span>
                  </div>
                ))}
                {!tradeCreditOversight.agreements.length ? (
                  <div className="wallet-empty-state">No trade credit agreements match this filter.</div>
                ) : null}
              </div>
            </section>
          ) : null}
          {session.user.role === "PLATFORM_ADMIN" ? (
            <section className="workflow-panel">
              <div className="cycle-header">
                <span>
                  <p className="metric-label">Reports queue (platform admin)</p>
                  <h2>{adminReports.reports.length} shown</h2>
                </span>
                <select
                  onChange={(event) => onRefreshAdminReports(event.target.value as "OPEN" | "UNDER_REVIEW" | "ALL")}
                  value={reportStatusFilter}
                >
                  <option value="OPEN">Open</option>
                  <option value="UNDER_REVIEW">Under review</option>
                  <option value="ALL">All</option>
                </select>
              </div>
              <div className="status-list compact">
                {adminReports.reports.map((report) => (
                  <div key={report.id}>
                    <span>
                      <strong>{report.category}</strong>
                      <small> &middot; {report.reporterName} ({report.reporterEmail})</small>
                      <small> &middot; {report.description}</small>
                      {report.assignedToName ? <small> &middot; Assigned: {report.assignedToName}</small> : null}
                      <span className={`status-pill ${statusPillClass(report.status)}`}>{report.status}</span>
                      {report.status === "OPEN" ? (
                        <button
                          className="ghost-button small-button"
                          disabled={actionStatus !== "idle"}
                          onClick={() => onAssignReport(report.id)}
                          type="button"
                        >
                          Assign to me
                        </button>
                      ) : null}
                      {report.status === "OPEN" || report.status === "UNDER_REVIEW" ? (
                        <>
                          <input
                            onChange={(event) =>
                              setResolutionNotesDraft((current) => ({ ...current, [report.id]: event.target.value }))
                            }
                            placeholder="Resolution notes"
                            value={resolutionNotesDraft[report.id] ?? ""}
                          />
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onResolveReport(report.id, "RESOLVED")}
                            type="button"
                          >
                            Resolve
                          </button>
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onResolveReport(report.id, "DISMISSED")}
                            type="button"
                          >
                            Dismiss
                          </button>
                        </>
                      ) : null}
                    </span>
                  </div>
                ))}
                {!adminReports.reports.length ? <div className="wallet-empty-state">No reports match this filter.</div> : null}
              </div>
            </section>
          ) : null}
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Peer-to-peer loans</p>
              <h2>Propose a loan agreement</h2>
            </div>
            <form className="inline-form" onSubmit={onProposeP2PAgreement}>
              <label>
                <span>Borrower email</span>
                <input
                  onChange={(event) => setP2pBorrowerEmail(event.target.value)}
                  required
                  type="email"
                  value={p2pBorrowerEmail}
                />
              </label>
              <label>
                <span>Principal (NGN)</span>
                <input
                  inputMode="numeric"
                  min={100}
                  onChange={(event) => setP2pPrincipalAmount(event.target.value)}
                  required
                  type="number"
                  value={p2pPrincipalAmount}
                />
              </label>
              <label>
                <span>Interest (NGN)</span>
                <input
                  inputMode="numeric"
                  min={0}
                  onChange={(event) => setP2pInterestAmount(event.target.value)}
                  type="number"
                  value={p2pInterestAmount}
                />
              </label>
              <label>
                <span>Due date</span>
                <input
                  onChange={(event) => setP2pDueAt(event.target.value)}
                  required
                  type="date"
                  value={p2pDueAt}
                />
              </label>
              <label>
                <span>Purpose (optional)</span>
                <input onChange={(event) => setP2pPurpose(event.target.value)} value={p2pPurpose} />
              </label>
              <label>
                <span>Borrower phone (optional)</span>
                <input
                  onChange={(event) => setP2pBorrowerPhone(event.target.value)}
                  placeholder="+2348012345678"
                  type="tel"
                  value={p2pBorrowerPhone}
                />
              </label>
              <label>
                <span>
                  <input
                    checked={p2pBorrowerWhatsappOptIn}
                    disabled={!p2pBorrowerPhone.trim()}
                    onChange={(event) => setP2pBorrowerWhatsappOptIn(event.target.checked)}
                    type="checkbox"
                  />{" "}
                  This number is on WhatsApp — send the borrower an invite
                </span>
              </label>
              <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                Propose agreement
              </button>
            </form>
            <div className="mini-section">
              <p className="metric-label">My loan agreements</p>
              <div className="status-list compact">
                {myP2PAgreements.agreements.map((agreement) => {
                  const isLender = agreement.lenderId === session.user.id;
                  return (
                    <div key={agreement.id}>
                      <span>
                        <strong>
                          {isLender ? "Lending" : "Borrowing"} NGN {agreement.principalAmount.toLocaleString()}
                        </strong>
                        <small>
                          {" "}
                          &middot; Repayable NGN {agreement.totalRepayable.toLocaleString()} &middot; Outstanding NGN{" "}
                          {agreement.outstanding.toLocaleString()} &middot; Due {new Date(agreement.dueAt).toLocaleDateString()}
                          {agreement.whatsappInviteSentAt ? <> &middot; WhatsApp invite sent</> : null}
                        </small>
                      </span>
                      <span className={`status-pill ${statusPillClass(agreement.status)}`}>{agreement.status}</span>
                      {!isLender && agreement.status === "PROPOSED" ? (
                        <span className="inline-actions">
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRespondToP2PAgreement(agreement.id, "ACCEPTED")}
                            type="button"
                          >
                            Accept
                          </button>
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRespondToP2PAgreement(agreement.id, "DECLINED")}
                            type="button"
                          >
                            Decline
                          </button>
                        </span>
                      ) : null}
                      {isLender && agreement.status === "PROPOSED" ? (
                        <button
                          className="ghost-button small-button"
                          disabled={actionStatus !== "idle"}
                          onClick={() => onCancelP2PAgreement(agreement.id)}
                          type="button"
                        >
                          Cancel
                        </button>
                      ) : null}
                      {!isLender && agreement.status === "ACTIVE" ? (
                        <span className="inline-actions">
                          <input
                            inputMode="numeric"
                            onChange={(event) =>
                              setP2pRepaymentDraft((current) => ({ ...current, [agreement.id]: event.target.value }))
                            }
                            placeholder="Amount"
                            type="number"
                            value={p2pRepaymentDraft[agreement.id] ?? ""}
                          />
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRepayP2PAgreement(agreement.id)}
                            type="button"
                          >
                            Repay
                          </button>
                        </span>
                      ) : null}
                      {agreement.status === "ACTIVE" && new Date(agreement.dueAt).getTime() <= Date.now() ? (
                        <button
                          className="ghost-button small-button"
                          disabled={actionStatus !== "idle"}
                          onClick={() => onEvaluateP2PAgreement(agreement.id)}
                          type="button"
                        >
                          Evaluate (overdue)
                        </button>
                      ) : null}
                    </div>
                  );
                })}
                {!myP2PAgreements.agreements.length ? (
                  <div className="wallet-empty-state">No loan agreements yet.</div>
                ) : null}
              </div>
            </div>
          </section>
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Trade credit</p>
              <h2>Propose goods on credit</h2>
            </div>
            <div className="inline-form">
              <label>
                <span>Look up a buyer's trust profile</span>
                <input
                  onChange={(event) => setTcBuyerLookupEmail(event.target.value)}
                  type="email"
                  value={tcBuyerLookupEmail}
                />
              </label>
              <button
                className="ghost-button"
                disabled={actionStatus !== "idle"}
                onClick={onLookupTradeCreditBuyer}
                type="button"
              >
                Look up
              </button>
            </div>
            {tcBuyerLookupResult ? (
              <div className="status-list compact">
                <div>
                  <span>{tcBuyerLookupResult.buyerName}</span>
                  <strong>
                    Score {tcBuyerLookupResult.assistScore} ({tcBuyerLookupResult.confidence} confidence) &middot;{" "}
                    {tcBuyerLookupResult.verificationLevel}
                  </strong>
                </div>
              </div>
            ) : null}
            <form className="inline-form" onSubmit={onProposeTradeCreditAgreement}>
              <label>
                <span>Buyer Assist email (optional)</span>
                <input
                  onChange={(event) => setTcBuyerEmail(event.target.value)}
                  type="email"
                  value={tcBuyerEmail}
                />
              </label>
              <label>
                <span>Buyer name (for phone-only invite)</span>
                <input onChange={(event) => setTcBuyerName(event.target.value)} type="text" value={tcBuyerName} />
              </label>
              <label>
                <span>Goods description</span>
                <input
                  onChange={(event) => setTcGoodsDescription(event.target.value)}
                  required
                  value={tcGoodsDescription}
                />
              </label>
              <label>
                <span>Credit amount (NGN)</span>
                <input
                  inputMode="numeric"
                  min={100}
                  onChange={(event) => setTcCreditAmount(event.target.value)}
                  required
                  type="number"
                  value={tcCreditAmount}
                />
              </label>
              <label>
                <span>Due date</span>
                <input onChange={(event) => setTcDueAt(event.target.value)} required type="date" value={tcDueAt} />
              </label>
              <label>
                <span>Buyer phone (optional)</span>
                <input
                  onChange={(event) => setTcBuyerPhone(event.target.value)}
                  placeholder="+2348012345678"
                  type="tel"
                  value={tcBuyerPhone}
                />
              </label>
              <label>
                <span>
                  <input
                    checked={tcBuyerWhatsappOptIn}
                    disabled={!tcBuyerPhone.trim()}
                    onChange={(event) => setTcBuyerWhatsappOptIn(event.target.checked)}
                    type="checkbox"
                  />{" "}
                  Prepare a WhatsApp notice after creation
                </span>
              </label>
              <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                Propose agreement
              </button>
            </form>
            <div className="mini-section">
              <p className="metric-label">My trade credit agreements</p>
              <div className="status-list compact">
                {myTradeCreditAgreements.agreements.map((agreement) => {
                  const isSupplier = agreement.supplierId === session.user.id;
                  return (
                    <div key={agreement.id}>
                      <span>
                        <strong>
                          {isSupplier ? "Supplying" : "Buying"}: {agreement.goodsDescription}
                        </strong>
                        <small>
                          {" "}
                          &middot; NGN {agreement.creditAmount.toLocaleString()} credit &middot; Outstanding NGN{" "}
                          {agreement.outstanding.toLocaleString()} &middot; Due {new Date(agreement.dueAt).toLocaleDateString()}
                          {agreement.whatsappInviteSentAt ? <> &middot; WhatsApp invite sent</> : null}
                        </small>
                      </span>
                      <span className={`status-pill ${statusPillClass(agreement.status)}`}>{agreement.status}</span>
                      {!isSupplier && agreement.status === "PROPOSED" ? (
                        <span className="inline-actions">
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRespondToTradeCreditAgreement(agreement.id, "ACCEPTED")}
                            type="button"
                          >
                            Accept
                          </button>
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRespondToTradeCreditAgreement(agreement.id, "DECLINED")}
                            type="button"
                          >
                            Decline
                          </button>
                        </span>
                      ) : null}
                      {isSupplier && agreement.status === "PROPOSED" ? (
                        <button
                          className="ghost-button small-button"
                          disabled={actionStatus !== "idle"}
                          onClick={() => onCancelTradeCreditAgreement(agreement.id)}
                          type="button"
                        >
                          Cancel
                        </button>
                      ) : null}
                      {!isSupplier && agreement.status === "ACTIVE" ? (
                        <span className="inline-actions">
                          <input
                            inputMode="numeric"
                            onChange={(event) =>
                              setTcRepaymentDraft((current) => ({ ...current, [agreement.id]: event.target.value }))
                            }
                            placeholder="Amount"
                            type="number"
                            value={tcRepaymentDraft[agreement.id] ?? ""}
                          />
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onRepayTradeCreditAgreement(agreement.id)}
                            type="button"
                          >
                            Repay
                          </button>
                        </span>
                      ) : null}
                      {agreement.status === "ACTIVE" && new Date(agreement.dueAt).getTime() <= Date.now() ? (
                        <button
                          className="ghost-button small-button"
                          disabled={actionStatus !== "idle"}
                          onClick={() => onEvaluateTradeCreditAgreement(agreement.id)}
                          type="button"
                        >
                          Evaluate (overdue)
                        </button>
                      ) : null}
                    </div>
                  );
                })}
                {!myTradeCreditAgreements.agreements.length ? (
                  <div className="wallet-empty-state">No trade credit agreements yet.</div>
                ) : null}
              </div>
            </div>
          </section>
          <section className="workflow-panel">
            <div className="cycle-header">
              <span>
                <p className="metric-label">Delivery ops</p>
                <h2>{notificationDeliveries.metrics.failed} failed</h2>
                <small>
                  {notificationDeliveries.metrics.queued} queued / {notificationDeliveries.metrics.sent} sent /{" "}
                  {notificationDeliveries.metrics.total} total
                </small>
              </span>
              <div className="cycle-actions">
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={() => refreshOperations(session.tokens.accessToken)}
                  type="button"
                >
                  Apply
                </button>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onProcessNotificationDeliveries}
                  type="button"
                >
                  Process
                </button>
              </div>
            </div>
            <div className="form-row">
              <label>
                Channel
                <select
                  value={deliveryFilterChannel}
                  onChange={(event) =>
                    setDeliveryFilterChannel(event.target.value as NotificationChannel | "ALL")
                  }
                >
                  <option value="ALL">All channels</option>
                  {notificationChannels.map((channel) => (
                    <option key={channel} value={channel}>
                      {channel}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={deliveryFilterStatus}
                  onChange={(event) =>
                    setDeliveryFilterStatus(event.target.value as NotificationDeliveryStatus | "ALL")
                  }
                >
                  <option value="ALL">All status</option>
                  {notificationDeliveryStatuses.map((deliveryStatus) => (
                    <option key={deliveryStatus} value={deliveryStatus}>
                      {deliveryStatus}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="ops-list">
              {notificationDeliveries.deliveries.slice(0, 4).map((delivery) => (
                <div className="ops-row" key={delivery.id}>
                  <span>
                    <strong>{delivery.channel} / {delivery.status}</strong>
                    <small>{delivery.notification.title}</small>
                    <small>
                      {delivery.user.email} / {delivery.attemptedAt ? new Date(delivery.attemptedAt).toLocaleString() : "Not attempted"}
                    </small>
                    {delivery.errorMessage ? <small>{delivery.errorMessage}</small> : null}
                  </span>
                  {delivery.status === "FAILED" ? (
                    <button
                      className="ghost-button small-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onRetryNotificationDelivery(delivery.id)}
                      type="button"
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
              ))}
              {!notificationDeliveries.deliveries.length ? <strong>0</strong> : null}
            </div>
          </section>
          <section className="workflow-panel">
            <div className="cycle-header">
              <span>
                <p className="metric-label">Template test</p>
                <h2>{templatePreview ? templatePreview.template.channel : templateChannel}</h2>
              </span>
              <div className="cycle-actions">
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onPreviewNotificationTemplate}
                  type="button"
                >
                  Preview
                </button>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onSendNotificationTemplateTest}
                  type="button"
                >
                  Send test
                </button>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onCreateNotificationTemplateVersion}
                  type="button"
                >
                  Save draft
                </button>
              </div>
            </div>
            <div className="form-row">
              <label>
                Template
                <select
                  value={templateKey}
                  onChange={(event) => onTemplateKeyChange(event.target.value as NotificationTemplateKey)}
                >
                  {(templateCatalog?.templates ?? notificationTemplateKeys.map((key) => ({ key }))).map((template) => (
                    <option key={template.key} value={template.key}>
                      {template.key}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Channel
                <select
                  value={templateChannel}
                  onChange={(event) => setTemplateChannel(event.target.value as NotificationChannel)}
                >
                  {(selectedTemplateCatalogEntry?.supportedChannels ?? notificationChannels).map((channel) => (
                    <option key={channel} value={channel}>
                      {channel}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {selectedTemplateCatalogEntry ? (
              <div className="ops-list">
                <div className="ops-row">
                  <span>
                    <strong>{selectedTemplateCatalogEntry.description}</strong>
                    <small>
                      Channels: {selectedTemplateCatalogEntry.supportedChannels.join(" / ")}
                    </small>
                    <small>
                      Variables:{" "}
                      {selectedTemplateCatalogEntry.variables.length
                        ? selectedTemplateCatalogEntry.variables
                            .map((variable) => `${variable.key}=${JSON.stringify(variable.example)}`)
                            .join(" / ")
                        : "None"}
                    </small>
                  </span>
                </div>
              </div>
            ) : null}
            <label>
              Locale
              <input value={templateLocale} onChange={(event) => setTemplateLocale(event.target.value)} />
            </label>
            <label>
              Variables
              <textarea
                value={templateVariables}
                onChange={(event) => setTemplateVariables(event.target.value)}
                rows={4}
              />
            </label>
            <div className="form-row">
              <label>
                Draft title
                <input value={templateDraftTitle} onChange={(event) => setTemplateDraftTitle(event.target.value)} />
              </label>
              <label>
                Version status
                <select
                  value={templateVersionStatus}
                  onChange={(event) =>
                    setTemplateVersionStatus(event.target.value as NotificationTemplateVersionStatus | "ALL")
                  }
                >
                  <option value="ALL">All versions</option>
                  {notificationTemplateVersionStatuses.map((versionStatus) => (
                    <option key={versionStatus} value={versionStatus}>
                      {versionStatus}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Draft body
              <textarea
                value={templateDraftBody}
                onChange={(event) => setTemplateDraftBody(event.target.value)}
                rows={3}
              />
            </label>
            {templatePreview ? (
              <div className="ops-list">
                <div className="ops-row">
                  <span>
                    <strong>{templatePreview.template.title}</strong>
                    <small>{templatePreview.template.body}</small>
                    <small>
                      {templatePreview.template.key} / {templatePreview.template.locale}
                    </small>
                  </span>
                </div>
              </div>
            ) : null}
            <div className="ops-list">
              <div className="cycle-header">
                <span>
                  <p className="metric-label">Template versions</p>
                </span>
                <button
                  className="ghost-button small-button"
                  disabled={actionStatus !== "idle"}
                  onClick={() => refreshOperations(session.tokens.accessToken)}
                  type="button"
                >
                  Apply
                </button>
              </div>
              {templateVersions.versions.slice(0, 5).map((version) => (
                <div className="ops-row" key={version.id}>
                  <span>
                    <strong>
                      v{version.version} / {version.status}
                    </strong>
                    <small>
                      {version.templateKey} / {version.locale} / {version.channel}
                    </small>
                    <small>{version.title}</small>
                    <small>{version.approvedAt ? `Approved ${new Date(version.approvedAt).toLocaleString()}` : "Waiting for approval"}</small>
                  </span>
                  <button
                    className="ghost-button small-button"
                    disabled={actionStatus !== "idle"}
                    onClick={() => onReviewNotificationTemplateVersion(version.id)}
                    type="button"
                  >
                    Review
                  </button>
                  {version.status === "APPROVED" ? (
                    <button
                      className="ghost-button small-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onRestoreNotificationTemplateVersionDraft(version.id)}
                      type="button"
                    >
                      Restore draft
                    </button>
                  ) : null}
                  {version.status === "DRAFT" ? (
                    <button
                      className="ghost-button small-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onApproveNotificationTemplateVersion(version.id)}
                      type="button"
                    >
                      Approve
                    </button>
                  ) : null}
                </div>
              ))}
              {!templateVersions.versions.length ? <strong>0</strong> : null}
              {templateVersionDiff ? (
                <div className="ops-row diff-row">
                  <span>
                    <strong>
                      Review v{templateVersionDiff.source.version}
                      {templateVersionDiff.target ? ` against v${templateVersionDiff.target.version}` : ""}
                    </strong>
                    <small>
                      Title: {templateVersionDiff.changes.titleChanged ? "Changed" : "No change"}
                    </small>
                    <small>
                      Current: {templateVersionDiff.changes.targetTitle ?? "No approved comparison"}
                    </small>
                    <small>
                      Selected: {templateVersionDiff.changes.sourceTitle}
                    </small>
                    <small>
                      Body: {templateVersionDiff.changes.bodyChanged ? "Changed" : "No change"}
                    </small>
                    <small>
                      Current: {templateVersionDiff.changes.targetBody ?? "No approved comparison"}
                    </small>
                    <small>
                      Selected: {templateVersionDiff.changes.sourceBody}
                    </small>
                  </span>
                </div>
              ) : null}
            </div>
            <div className="ops-list">
              <div>
                <p className="metric-label">Recent test sends</p>
              </div>
              <div className="form-row">
                <label>
                  History template
                  <select
                    value={templateHistoryKey}
                    onChange={(event) => setTemplateHistoryKey(event.target.value as NotificationTemplateKey | "ALL")}
                  >
                    <option value="ALL">All templates</option>
                    {notificationTemplateKeys.map((historyTemplateKey) => (
                      <option key={historyTemplateKey} value={historyTemplateKey}>
                        {historyTemplateKey}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  History channel
                  <select
                    value={templateHistoryChannel}
                    onChange={(event) => setTemplateHistoryChannel(event.target.value as NotificationChannel | "ALL")}
                  >
                    <option value="ALL">All channels</option>
                    {notificationChannels.map((channel) => (
                      <option key={channel} value={channel}>
                        {channel}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label>
                  History status
                  <select
                    value={templateHistoryStatus}
                    onChange={(event) =>
                      setTemplateHistoryStatus(event.target.value as NotificationDeliveryStatus | "ALL")
                    }
                  >
                    <option value="ALL">All status</option>
                    {notificationDeliveryStatuses.map((deliveryStatus) => (
                      <option key={deliveryStatus} value={deliveryStatus}>
                        {deliveryStatus}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="cycle-actions align-end">
                  <button
                    className="ghost-button small-button"
                    disabled={actionStatus !== "idle"}
                    onClick={() => refreshOperations(session.tokens.accessToken)}
                    type="button"
                  >
                    Apply
                  </button>
                  <button
                    className="ghost-button small-button"
                    disabled={!templateTestSends.history.length}
                    onClick={onExportTemplateTestSends}
                    type="button"
                  >
                    Export
                  </button>
                </div>
              </div>
              {templateTestSends.history.slice(0, 5).map((item) => (
                <div className="ops-row" key={item.id}>
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {item.templateKey ?? "Unknown template"} / {item.templateLocale ?? "Unknown locale"} /{" "}
                      {new Date(item.createdAt).toLocaleString()}
                    </small>
                    <small>
                      {item.deliveries.length
                        ? item.deliveries.map((delivery) => `${delivery.channel}:${delivery.status}`).join(" / ")
                        : "No delivery attempts"}
                    </small>
                  </span>
                </div>
              ))}
              {!templateTestSends.history.length ? <strong>0</strong> : null}
            </div>
          </section>
        </div>
        ) : null}
        {activePage === "money" ? (
        <div className="panel-grid">
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Wallet</p>
              <h2>{activeWallet ? activeWallet.status : wallet?.nextStep ?? "Not loaded"}</h2>
            </div>
            {activeWallet ? (
              <div className="status-list compact">
                <div>
                  <span>Provider</span>
                  <strong>{activeWallet.provider}</strong>
                </div>
                <div>
                  <span>Balance</span>
                  <strong>
                    {activeWallet.currency} {activeWallet.balance.toLocaleString()}
                  </strong>
                </div>
              </div>
            ) : null}
            <button
              className="primary-button"
              disabled={actionStatus !== "idle" || Boolean(activeWallet)}
              onClick={onCreateWallet}
              type="button"
            >
              {actionStatus === "wallet" ? "Creating..." : activeWallet ? "Wallet active" : "Create wallet"}
            </button>
            {activeWallet ? (
              <div className="inline-form">
                <label>
                  <span>Deposit amount (NGN)</span>
                  <input
                    inputMode="numeric"
                    min={100}
                    onChange={(event) => setDepositAmount(event.target.value)}
                    type="number"
                    value={depositAmount}
                  />
                </label>
                <button
                  className="ghost-button"
                  disabled={actionStatus !== "idle"}
                  onClick={onDepositToWallet}
                  type="button"
                >
                  {actionStatus === "deposit" ? "Depositing..." : "Deposit"}
                </button>
              </div>
            ) : null}
            {activeWallet ? (
              <div className="inline-form">
                <label>
                  <span>Withdraw amount (NGN)</span>
                  <input
                    inputMode="numeric"
                    min={100}
                    onChange={(event) => setWithdrawAmount(event.target.value)}
                    type="number"
                    value={withdrawAmount}
                  />
                </label>
                <button
                  className="ghost-button"
                  disabled={actionStatus !== "idle" || activeWallet.balance < Number(withdrawAmount || 0)}
                  onClick={onWithdrawFromWallet}
                  type="button"
                >
                  {actionStatus === "withdraw" ? "Withdrawing..." : "Withdraw"}
                </button>
              </div>
            ) : null}
            <div className="mini-section">
              <div className="section-header">
                <p className="metric-label">Transaction history</p>
                <select
                  className="small-select"
                  onChange={(event) => setTransactionTypeFilter(event.target.value as typeof transactionTypeFilter)}
                  value={transactionTypeFilter}
                >
                  <option value="ALL">All</option>
                  <option value="CREDIT">Credits</option>
                  <option value="DEBIT">Debits</option>
                </select>
              </div>
              {(() => {
                const filtered = walletTransactions.transactions.filter(
                  (transaction) => transactionTypeFilter === "ALL" || transaction.type === transactionTypeFilter
                );

                if (!filtered.length) {
                  return (
                    <div className="wallet-empty-state">
                      {walletTransactions.transactions.length
                        ? `No ${transactionTypeFilter.toLowerCase()} transactions yet.`
                        : "No transactions yet. Deposit funds to get started."}
                    </div>
                  );
                }

                return (
                  <>
                    <div className="transaction-list">
                      {filtered.map((transaction) => (
                        <div className="transaction-row" key={transaction.id}>
                          <span className={`transaction-icon ${transaction.type === "CREDIT" ? "credit" : "debit"}`}>
                            {transaction.type === "CREDIT" ? "+" : "-"}
                          </span>
                          <span className="transaction-details">
                            <span className="transaction-title">
                              {describeTransaction(transaction)}
                            </span>
                            <span className="transaction-meta">
                              {new Date(transaction.createdAt).toLocaleString()}
                            </span>
                          </span>
                          <span className={`transaction-amount ${transaction.type === "CREDIT" ? "credit" : "debit"}`}>
                            <strong>
                              {transaction.type === "CREDIT" ? "+" : "-"}NGN {transaction.amount.toLocaleString()}
                            </strong>
                            <span className={`status-pill ${transaction.status.toLowerCase()}`}>{transaction.status}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                    {walletTransactions.transactions.length >= transactionsTake ? (
                      <button
                        className="ghost-button small-button"
                        disabled={actionStatus !== "idle"}
                        onClick={onLoadMoreTransactions}
                        type="button"
                      >
                        {actionStatus === "deposit" ? "Loading..." : "Load more"}
                      </button>
                    ) : null}
                  </>
                );
              })()}
            </div>
          </section>
          <section className="workflow-panel">
            <div>
              <p className="metric-label">Identity</p>
              <h2>{identity?.verification.identityVerified ? "Verified" : "Pending"}</h2>
            </div>
            <div className="status-list compact">
              <div>
                <span>NIN stored</span>
                <strong>{identity ? "No" : "-"}</strong>
              </div>
              <div>
                <span>BVN stored</span>
                <strong>{identity ? "No" : "-"}</strong>
              </div>
            </div>
            <button
              className="primary-button"
              disabled={actionStatus !== "idle" || !activeWallet}
              onClick={onVerifyIdentity}
              type="button"
            >
              {actionStatus === "identity" ? "Checking..." : "Run identity check"}
            </button>
          </section>
        </div>
        ) : null}
        {activePage === "groups" ? (
        <>
        <section className="group-discovery">
          <div className="group-discovery-controls">
            <label>
              <span>Search Groups</span>
              <input
                onChange={(event) => setGroupSearch(event.target.value)}
                placeholder="Search by name or trust tier..."
                value={groupSearch}
              />
            </label>
            <label>
              <span>Frequency</span>
              <select
                onChange={(event) =>
                  setGroupFrequencyFilter(event.target.value as "ALL" | CreateGroupPayload["contributionFrequency"])
                }
                value={groupFrequencyFilter}
              >
                <option value="ALL">All Frequencies</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </select>
            </label>
          </div>
          <div className="group-tier-filter">
            <p className="metric-label">Filter by Trust Tier</p>
            {[
              { label: "All Tiers", value: "ALL" },
              { label: "Standard", value: "STANDARD" },
              { label: "Enhanced", value: "ENHANCED" },
              { label: "Premium", value: "PREMIUM_TRUST" }
            ].map((tier) => (
              <button
                className={groupTrustTierFilter === tier.value ? "filter-chip active" : "filter-chip"}
                key={tier.value}
                onClick={() => setGroupTrustTierFilter(tier.value as typeof groupTrustTierFilter)}
                type="button"
              >
                {tier.label}
              </button>
            ))}
          </div>
          <div className="group-bento-grid">
            {filteredGroups.map((group) => (
              <button
                className={`group-bento-card ${group.trustTier.toLowerCase().replace("_", "-")}`}
                key={group.id}
                onClick={() => onSelectGroup(group.id)}
                type="button"
              >
                <span className="group-bento-accent" />
                <span className="group-bento-header">
                  <span>
                    <small>{groupTrustPoolLabel(group.trustTier)}</small>
                    <strong>{group.name}</strong>
                  </span>
                  <span className="group-bento-icon">G</span>
                </span>
                <span className="group-bento-stat">
                  <span>Contribution</span>
                  <strong>NGN {group.contributionAmount.toLocaleString()} <small>/{frequencySuffix(group.contributionFrequency)}</small></strong>
                </span>
                <span className="group-bento-stat">
                  <span>Slots Remaining</span>
                  <strong>{group.memberCap == null ? "∞" : Math.max(0, group.memberCap - group.memberCount)} <small>of {group.memberCap ?? "Open"}</small></strong>
                </span>
                <span className={`trust-requirement ${group.trustTier.toLowerCase().replace("_", "-")}`}>
                  {groupTrustRequirementLabel(group.trustTier)}
                </span>
                <span className="primary-button group-card-action">View Details</span>
              </button>
            ))}
            {!filteredGroups.length ? (
              <div className="wallet-empty-state">No groups match this search and filter combination.</div>
            ) : null}
          </div>
        </section>
        <div className="groups-layout">
          <form className="workflow-panel group-form" onSubmit={onCreateGroup}>
            <div>
              <p className="metric-label">Groups</p>
              <h2>Create group</h2>
            </div>
            <label>
              <span>Name</span>
              <input
                minLength={3}
                onChange={(event) => setGroupForm({ ...groupForm, name: event.target.value })}
                required
                value={groupForm.name}
              />
            </label>
            <label>
              <span>Description</span>
              <textarea
                onChange={(event) => setGroupForm({ ...groupForm, description: event.target.value })}
                rows={3}
                value={groupForm.description}
              />
            </label>
            <div className="form-row">
              <label>
                <span>Amount</span>
                <input
                  min={100}
                  onChange={(event) =>
                    setGroupForm({ ...groupForm, contributionAmount: Number(event.target.value) })
                  }
                  required
                  type="number"
                  value={groupForm.contributionAmount}
                />
              </label>
              <label>
                <span>Member cap</span>
                <input
                  min={2}
                  onChange={(event) => setGroupForm({ ...groupForm, memberCap: Number(event.target.value) })}
                  required
                  type="number"
                  value={groupForm.memberCap}
                />
              </label>
              <label>
                <span>Admin fee per member</span>
                <input
                  disabled={!groupForm.adminFeeEnabled}
                  min={0}
                  onChange={(event) => setGroupForm({ ...groupForm, adminFeeAmount: Number(event.target.value) })}
                  required
                  type="number"
                  value={groupForm.adminFeeAmount}
                />
              </label>
            </div>
            <div className="form-row">
              <label className="checkbox-row">
                <input
                  checked={groupForm.adminFeeEnabled}
                  onChange={(event) =>
                    setGroupForm({
                      ...groupForm,
                      adminFeeAmount: event.target.checked ? groupForm.adminFeeAmount : 0,
                      adminFeeEnabled: event.target.checked
                    })
                  }
                  type="checkbox"
                />
                <span>Admin fee on</span>
              </label>
              <label>
                <span>Frequency</span>
                <select
                  onChange={(event) =>
                    setGroupForm({
                      ...groupForm,
                      contributionFrequency: event.target.value as CreateGroupPayload["contributionFrequency"]
                    })
                  }
                  value={groupForm.contributionFrequency}
                >
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </label>
              <div className="field-note">Members choose how to pay the admin fee when joining.</div>
              <label>
                <span>Trust tier</span>
                <select
                  onChange={(event) =>
                    setGroupForm({ ...groupForm, trustTier: event.target.value as CreateGroupPayload["trustTier"] })
                  }
                  value={groupForm.trustTier}
                >
                  <option value="STANDARD">Standard</option>
                  <option value="ENHANCED">Enhanced</option>
                  <option value="PREMIUM_TRUST">Premium Trust</option>
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                <span>Enforcement</span>
                <select
                  onChange={(event) =>
                    setGroupForm({
                      ...groupForm,
                      enforcementMode: event.target.value as CreateGroupPayload["enforcementMode"]
                    })
                  }
                  value={groupForm.enforcementMode}
                >
                  <option value="LENIENT">Lenient</option>
                  <option value="STANDARD">Standard</option>
                  <option value="STRICT">Strict</option>
                </select>
              </label>
              <label>
                <span>Payout</span>
                <select
                  onChange={(event) =>
                    setGroupForm({ ...groupForm, payoutMethod: event.target.value as CreateGroupPayload["payoutMethod"] })
                  }
                  value={groupForm.payoutMethod}
                >
                  <option value="ROTATIONAL">Rotational</option>
                  <option value="SAVINGS">Savings</option>
                  <option value="CONTRIBUTION_ONLY">Contribution only</option>
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                <span>Payout order</span>
                <select
                  onChange={(event) =>
                    setGroupForm({
                      ...groupForm,
                      payoutOrderMethod: event.target.value as CreateGroupPayload["payoutOrderMethod"]
                    })
                  }
                  value={groupForm.payoutOrderMethod}
                >
                  <option value="FIXED_ORDER">Fixed order (join order)</option>
                  <option value="RANDOM_DRAW">Random draw</option>
                  <option value="ADMIN_ASSIGNED">Admin assigned</option>
                  <option value="VOTING_BASED">Voting based</option>
                </select>
              </label>
              <label>
                <span>Cooperative (optional)</span>
                <select
                  onChange={(event) =>
                    setGroupForm({
                      ...groupForm,
                      cooperativeId: event.target.value || undefined
                    })
                  }
                  value={groupForm.cooperativeId ?? ""}
                >
                  <option value="">None (personal group)</option>
                  {cooperatives.cooperatives.map((cooperative) => (
                    <option key={cooperative.id} value={cooperative.id}>
                      {cooperative.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button className="primary-button" disabled={actionStatus !== "idle"} type="submit">
              {actionStatus === "group" ? "Creating..." : "Create group"}
            </button>
          </form>
          <section className="workflow-panel group-list">
            <div>
              <p className="metric-label">Selected Group</p>
              <h2>{selectedGroup?.group.name ?? `${filteredGroups.length} visible`}</h2>
            </div>
            <div className="group-items">
              {filteredGroups.map((group) => (
                <button
                  className={selectedGroup?.group.id === group.id ? "group-item active" : "group-item"}
                  key={group.id}
                  onClick={() => onSelectGroup(group.id)}
                  type="button"
                >
                  <span>
                    <strong>{group.name}</strong>
                    <small>{group.trustTier} / {group.contributionFrequency}</small>
                  </span>
                  <span>{group.memberCount}/{group.memberCap}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="workflow-panel group-detail">
            <div>
              <p className="metric-label">Group detail</p>
              <h2>{selectedGroup?.group.name ?? "None selected"}</h2>
            </div>
            {selectedGroup ? (
              <>
                <div className="status-list compact">
                  <div>
                    <span>Status</span>
                    <span className={`status-pill ${statusPillClass(selectedGroup.group.status)}`}>
                      {selectedGroup.group.status}
                    </span>
                  </div>
                  <div>
                    <span>Members</span>
                    <strong>{selectedGroup.group.memberCount}/{selectedGroup.group.memberCap}</strong>
                  </div>
                  <div>
                    <span>Amount</span>
                    <strong>NGN {selectedGroup.group.contributionAmount.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span>Admin fee</span>
                    <strong>
                      {selectedGroup.group.adminFeeEnabled
                        ? `NGN ${selectedGroup.group.adminFeeAmount.toLocaleString()}`
                        : "No Admin Fee"}
                    </strong>
                  </div>
                  <div>
                    <span>Admin fee choice</span>
                    <strong>{selectedGroup.group.adminFeeEnabled ? "Member selects on join" : "No Admin Fee"}</strong>
                  </div>
                  <div>
                    <span>Debit mandate</span>
                    <strong>{selectedGroup.requirements.debitMandateRequired ? "Required" : "No"}</strong>
                  </div>
                  <div>
                    <span>Enforcement</span>
                    <strong>{describeEnforcementMode(selectedGroup.group.enforcementMode)}</strong>
                  </div>
                  <div>
                    <span>Cycles paid</span>
                    <strong>{selectedGroup.cycleSummary.paidCycles}/{selectedGroup.cycleSummary.totalCycles}</strong>
                  </div>
                  <div>
                    <span>Collected</span>
                    <strong>NGN {selectedGroup.cycleSummary.totalCollected.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span>Paid out</span>
                    <strong>NGN {selectedGroup.cycleSummary.totalPaidOut.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span>Cycle next</span>
                    <strong>
                      {selectedGroup.cycleSummary.nextAction === "GROUP_COMPLETED"
                        ? "Completed"
                        : selectedGroup.cycleSummary.activeCycleNumber
                          ? `Cycle ${selectedGroup.cycleSummary.activeCycleNumber}`
                          : selectedGroup.cycleSummary.nextAction}
                    </strong>
                  </div>
                  {selectedGroup.cycleSummary.lastPayoutCompletedAt ? (
                    <div>
                      <span>Last payout</span>
                      <strong>{new Date(selectedGroup.cycleSummary.lastPayoutCompletedAt).toLocaleDateString()}</strong>
                    </div>
                  ) : null}
                </div>
                <div className="mini-section">
                  <p className="metric-label">Members</p>
                  <div className="member-list">
                    {selectedGroup.members.map((member) => (
                      <div className="member-row" key={member.id}>
                        <span>
                          <strong>{member.name}</strong>
                          <small>{member.role} / {member.status}</small>
                        </span>
                        <span className="member-actions">
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle"}
                            onClick={() => onViewMemberScore(member.userId, member.name)}
                            type="button"
                          >
                            {actionStatus === "score" ? "Loading..." : "Score"}
                          </button>
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle" || member.userId === session.user.id}
                            onClick={() => onRecordCommunityTrustSignal(member.userId, "ENDORSEMENT")}
                            type="button"
                          >
                            Endorse
                          </button>
                          <button
                            className="ghost-button small-button"
                            disabled={actionStatus !== "idle" || member.userId === session.user.id}
                            onClick={() => onRecordCommunityTrustSignal(member.userId, "CONCERN")}
                            type="button"
                          >
                            Concern
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                  {selectedGroup.communityTrustSignals.length ? (
                    <div className="signal-list">
                      {selectedGroup.communityTrustSignals.slice(0, 4).map((signal) => (
                        <div className="signal-row" key={signal.id}>
                          <span>
                            <strong>{signal.signalType}</strong>
                            <small>{signal.fromUserName} to {signal.toUserName}</small>
                          </span>
                          <strong>{signal.signalType === "ENDORSEMENT" ? "+5" : "-10"}</strong>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {selectedMemberScore ? (
                    <div className="member-score-card">
                      <div className="cycle-header">
                        <span>
                          <strong>{selectedMemberScore.memberName}</strong>
                          <small>{selectedMemberScore.score.score.confidence}</small>
                        </span>
                        <strong>{selectedMemberScore.score.score.score}</strong>
                      </div>
                      <div className="status-list compact">
                        <div>
                          <span>Identity</span>
                          <strong>{selectedMemberScore.score.score.components.identityWallet}</strong>
                        </div>
                        <div>
                          <span>Reliability</span>
                          <strong>{selectedMemberScore.score.score.components.contributionReliability}</strong>
                        </div>
                        <div>
                          <span>Events</span>
                          <strong>{selectedMemberScore.score.events.length}</strong>
                        </div>
                      </div>
                      <div className="event-strip">
                        {selectedMemberScore.score.events.slice(0, 3).map((event) => (
                          <span key={event.id}>
                            <strong>{atsEventLabel(event.eventType)}</strong>
                            <small>{atsEventPoints(event.eventType, event.points) > 0 ? `+${atsEventPoints(event.eventType, event.points)}` : atsEventPoints(event.eventType, event.points)}</small>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
                <form className="inline-form" onSubmit={onInviteMember}>
                  <label>
                    <span>Invite email</span>
                    <input
                      autoComplete="email"
                      inputMode="email"
                      onChange={(event) => setInviteEmail(event.target.value)}
                      placeholder="member@assist.local"
                      required
                      type="email"
                      value={inviteEmail}
                    />
                  </label>
                  <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                    Invite
                  </button>
                </form>
                <div className="mini-section">
                  <p className="metric-label">Pending invitations</p>
                  <strong>{selectedGroup.invitations.length}</strong>
                </div>
                <div className="mini-section">
                  <p className="metric-label">Join requests</p>
                  {selectedGroup.joinRequests.length ? (
                    <div className="review-list">
                      {selectedGroup.joinRequests.map((request) => (
                        <div className="review-item" key={request.id}>
                          <span>
                            <strong>{request.userName}</strong>
                            <small>{request.message ?? "No message"}</small>
                          </span>
                          <span className="review-actions">
                            <button
                              className="ghost-button small-button"
                              disabled={actionStatus !== "idle"}
                              onClick={() => onReviewJoinRequest(request.id, "DECLINED")}
                              type="button"
                            >
                              Decline
                            </button>
                            <button
                              className="primary-button small-button"
                              disabled={actionStatus !== "idle"}
                              onClick={() => onReviewJoinRequest(request.id, "APPROVED")}
                              type="button"
                            >
                              Approve
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <strong>0</strong>
                  )}
                </div>
                <button
                  className="primary-button"
                  disabled={actionStatus !== "idle" || !canStartSelectedGroup}
                  onClick={onStartGroup}
                  type="button"
                >
                  {actionStatus === "start" ? "Starting..." : "Start group"}
                </button>
                <div className="ops-list">
                  <div className="ops-row readiness-row">
                    <span>
                      <strong>{groupStartReadiness.title}</strong>
                      <small>{groupStartReadiness.body}</small>
                      <small>Next: {groupStartReadiness.nextAction}</small>
                    </span>
                  </div>
                </div>
                <div className="mini-section">
                  <p className="metric-label">Cycles</p>
                  {cycles.cycles.length ? (
                    <div className="cycle-list">
                      {cycles.cycles.map((cycle) => {
                        const collectionPercent = Math.min(
                          100,
                          Math.round((cycle.collectedTotal / Math.max(cycle.expectedTotal, 1)) * 100)
                        );
                        const signedInUserHasPaid = cycle.payments.some(
                          (payment) => payment.userId === session.user.id && payment.status === "PAID"
                        );

                        return (
                          <div className="cycle-card" key={cycle.id}>
                            <div className="cycle-header">
                              <span>
                                <strong>Cycle {cycle.cycleNumber}</strong>
                                <span className={`status-pill ${statusPillClass(cycle.state)}`}>{cycle.state}</span>
                              </span>
                              <strong>{collectionPercent}%</strong>
                            </div>
                            <div className="progress-track">
                              <span style={{ width: `${collectionPercent}%` }} />
                            </div>
                            <div className="status-list compact">
                              <div>
                                <span>Collected</span>
                                <strong>NGN {cycle.collectedTotal.toLocaleString()}</strong>
                              </div>
                              <div>
                                <span>Expected</span>
                                <strong>NGN {cycle.expectedTotal.toLocaleString()}</strong>
                              </div>
                              <div>
                                <span>Recipient</span>
                                <strong>{cycle.recipientName}</strong>
                              </div>
                              <div>
                                <span>Payout</span>
                                <span className={`status-pill ${statusPillClass(cycle.payout?.status ?? "PENDING")}`}>
                                  {cycle.payout?.status ?? "Pending"}
                                </span>
                              </div>
                              <div>
                                <span>Admin fees</span>
                                <strong>{cycle.adminFeeEnabled ? `NGN ${cycle.adminFeeTotalAmount.toLocaleString()}` : "No Admin Fee"}</strong>
                              </div>
                              {cycle.lateFeeTotalAmount > 0 ? (
                                <div>
                                  <span>Late fees</span>
                                  <strong>NGN {cycle.lateFeeTotalAmount.toLocaleString()}</strong>
                                </div>
                              ) : null}
                              <div>
                                <span>Fee mode</span>
                                <strong>
                                  {!cycle.adminFeeEnabled
                                    ? "No Admin Fee"
                                    : cycle.adminFeeMode === "TOP_UP"
                                      ? "Top up"
                                      : "Turn deduction"}
                                </strong>
                              </div>
                            </div>
                            <div className="payment-list">
                              {cycle.payments.map((payment) => (
                                <div className="payment-row" key={payment.id}>
                                  <span>{payment.memberName}</span>
                                  <strong>{payment.status}</strong>
                                </div>
                              ))}
                            </div>
                            <span className="review-actions">
                              <button
                                className="ghost-button small-button"
                                disabled={
                                  actionStatus !== "idle" ||
                                  signedInUserHasPaid ||
                                  !["COLLECTING", "GRACE", "NEEDS_ATTENTION"].includes(cycle.state)
                                }
                                onClick={() => onPayContribution(cycle.id)}
                                type="button"
                              >
                                Pay mine
                              </button>
                              <button
                                className="ghost-button small-button"
                                disabled={
                                  actionStatus !== "idle" ||
                                  !["COLLECTING", "GRACE", "NEEDS_ATTENTION"].includes(cycle.state)
                                }
                                onClick={() => onEvaluateCycle(cycle.id)}
                                type="button"
                              >
                                Evaluate
                              </button>
                              <button
                                className="primary-button small-button"
                                disabled={actionStatus !== "idle" || cycle.state !== "READY_TO_PAY"}
                                onClick={() => onProcessPayout(cycle.id)}
                                type="button"
                              >
                                Process payout
                              </button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="ops-list">
                      <div className="ops-row readiness-row">
                        <span>
                          <strong>{cycleReadiness.title}</strong>
                          <small>{cycleReadiness.body}</small>
                          <small>Next: {cycleReadiness.nextAction}</small>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
                <div className="mini-section">
                  <p className="metric-label">Governance</p>
                  {(() => {
                    const memberNames = new Map(selectedGroup.members.map((member) => [member.userId, member.name]));
                    const isGroupAdmin = selectedGroup.members.some(
                      (member) => member.userId === session.user.id && member.role === "ADMIN"
                    );
                    const openProposal = governanceProposals.proposals.find((proposal) => proposal.state === "OPEN");

                    return (
                      <>
                        {governanceProposals.proposals.length ? (
                          <div className="cycle-list">
                            {governanceProposals.proposals.map((proposal) => {
                              const isExit = proposal.type === "MEMBER_EXIT";
                              const proposalHasVoted = proposal.votes.some((vote) => vote.userId === session.user.id);

                              return (
                                <div className="cycle-card" key={proposal.id}>
                                  <div className="cycle-header">
                                    <span>
                                      <strong>{isExit ? "Exceptional exit" : "Payout order change"}</strong>
                                      <span className={`status-pill ${statusPillClass(proposal.state)}`}>{proposal.state}</span>
                                    </span>
                                    <strong>
                                      {proposal.tally.approve}/{proposal.quorumRequired} approve
                                    </strong>
                                  </div>
                                  <div className="status-list compact">
                                    {isExit ? (
                                      <>
                                        <div>
                                          <span>Member</span>
                                          <strong>{proposal.targetUserName ?? memberNames.get(proposal.targetUserId ?? "") ?? proposal.targetUserId}</strong>
                                        </div>
                                        <div>
                                          <span>Reason</span>
                                          <strong>{proposal.reason}</strong>
                                        </div>
                                      </>
                                    ) : (
                                      <div>
                                        <span>Proposed order</span>
                                        <strong>
                                          {proposal.proposedOrder
                                            .map((userId) => memberNames.get(userId) ?? userId)
                                            .join(" -> ")}
                                        </strong>
                                      </div>
                                    )}
                                    <div>
                                      <span>Votes cast</span>
                                      <strong>{proposal.tally.totalVotes}</strong>
                                    </div>
                                    <div>
                                      <span>Voting ends</span>
                                      <strong>{new Date(proposal.votingEndsAt).toLocaleString()}</strong>
                                    </div>
                                    <div>
                                      <span>Extensions used</span>
                                      <strong>{proposal.extensionCount}/2</strong>
                                    </div>
                                  </div>
                                  {proposal.state === "OPEN" ? (
                                    <span className="review-actions">
                                      <button
                                        className="ghost-button small-button"
                                        disabled={actionStatus !== "idle" || proposalHasVoted}
                                        onClick={() => onCastGovernanceVote(proposal.id, "APPROVE")}
                                        type="button"
                                      >
                                        {proposalHasVoted ? "Voted" : isExit ? "Continue without member" : "Approve"}
                                      </button>
                                      <button
                                        className="ghost-button small-button"
                                        disabled={actionStatus !== "idle" || proposalHasVoted}
                                        onClick={() => onCastGovernanceVote(proposal.id, "REJECT")}
                                        type="button"
                                      >
                                        {isExit ? "Terminate group" : "Reject"}
                                      </button>
                                      {isGroupAdmin ? (
                                        <button
                                          className="ghost-button small-button"
                                          disabled={actionStatus !== "idle" || proposal.extensionCount >= 2}
                                          onClick={() => onExtendGovernanceVoting(proposal.id)}
                                          type="button"
                                        >
                                          {isExit ? "Extend 48h" : "Extend 24h"}
                                        </button>
                                      ) : null}
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <strong>No governance proposals yet.</strong>
                        )}
                        {(() => {
                          const isPreStartAdminAssigned =
                            selectedGroup.group.status === "OPEN" && selectedGroup.group.payoutOrderMethod === "ADMIN_ASSIGNED";
                          const isPreStartVoting =
                            selectedGroup.group.status === "OPEN" && selectedGroup.group.payoutOrderMethod === "VOTING_BASED";
                          const canReorder =
                            isGroupAdmin &&
                            !openProposal &&
                            proposedOrderIds.length >= 2 &&
                            (selectedGroup.group.status === "ACTIVE" || isPreStartAdminAssigned || isPreStartVoting);

                          if (!canReorder) {
                            return null;
                          }

                          return (
                            <div className="ops-list">
                              <div className="ops-row readiness-row">
                                <span>
                                  <strong>
                                    {isPreStartAdminAssigned ? "Set starting payout order" : "Propose new payout order"}
                                  </strong>
                                  <small>
                                    {isPreStartAdminAssigned
                                      ? "This order will be used when you click Start group below."
                                      : "Only members without a scheduled cycle yet can be reordered."}
                                  </small>
                                </span>
                              </div>
                              <div className="member-list">
                                {proposedOrderIds.map((userId, index) => (
                                  <div className="member-row" key={userId}>
                                    <span>
                                      <strong>{index + 1}. {memberNames.get(userId) ?? userId}</strong>
                                    </span>
                                    <span className="member-actions">
                                      <button
                                        className="ghost-button small-button"
                                        disabled={index === 0}
                                        onClick={() => onMoveProposedMember(userId, "up")}
                                        type="button"
                                      >
                                        Up
                                      </button>
                                      <button
                                        className="ghost-button small-button"
                                        disabled={index === proposedOrderIds.length - 1}
                                        onClick={() => onMoveProposedMember(userId, "down")}
                                        type="button"
                                      >
                                        Down
                                      </button>
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {isPreStartAdminAssigned ? null : (
                                <button
                                  className="primary-button small-button"
                                  disabled={actionStatus !== "idle"}
                                  onClick={onCreateGovernanceProposal}
                                  type="button"
                                >
                                  Open vote
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        {isGroupAdmin && !openProposal && selectedGroup.members.length >= 2 ? (
                          <div className="ops-list">
                            <div className="ops-row readiness-row">
                              <span>
                                <strong>Propose exceptional member exit</strong>
                                <small>Death, incapacity, or permanent inability to continue. Pauses the current cycle and opens a 48-hour vote.</small>
                              </span>
                            </div>
                            <label>
                              <span>Member</span>
                              <select
                                onChange={(event) => setExitTargetUserId(event.target.value)}
                                value={exitTargetUserId}
                              >
                                <option value="">Select a member</option>
                                {selectedGroup.members.map((member) => (
                                  <option key={member.userId} value={member.userId}>
                                    {member.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              <span>Reason</span>
                              <input
                                minLength={5}
                                onChange={(event) => setExitReason(event.target.value)}
                                placeholder="e.g. Member is incapacitated and cannot continue."
                                value={exitReason}
                              />
                            </label>
                            <button
                              className="ghost-button small-button"
                              disabled={actionStatus !== "idle" || !exitTargetUserId || exitReason.trim().length < 5}
                              onClick={onCreateMemberExitProposal}
                              type="button"
                            >
                              Propose exit
                            </button>
                          </div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </>
            ) : null}
          </section>
        </div>
        </>
        ) : null}
        {activePage === "cooperatives" ? (
        <>
        {myCooperativeInvitations.invitations.length ? (
          <section className="workflow-panel">
            <div>
              <p className="metric-label">My cooperative invitations</p>
              <h2>{myCooperativeInvitations.invitations.length} pending</h2>
            </div>
            <div className="status-list compact">
              {myCooperativeInvitations.invitations.map((invitation) => (
                <div key={invitation.id}>
                  <span>
                    <strong>{invitation.cooperativeName}</strong>
                    {invitation.message ? <small> &middot; "{invitation.message}"</small> : null}
                  </span>
                  <span className="inline-actions">
                    <button
                      className="ghost-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onRespondToCooperativeInvitation(invitation.id, "ACCEPTED")}
                      type="button"
                    >
                      Accept
                    </button>
                    <button
                      className="ghost-button"
                      disabled={actionStatus !== "idle"}
                      onClick={() => onRespondToCooperativeInvitation(invitation.id, "DECLINED")}
                      type="button"
                    >
                      Decline
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        <div className="groups-layout">
          <form className="workflow-panel group-form" onSubmit={onCreateCooperative}>
            <div>
              <p className="metric-label">Cooperatives</p>
              <h2>Create cooperative</h2>
            </div>
            <label>
              <span>Name</span>
              <input
                minLength={3}
                onChange={(event) => setNewCooperativeName(event.target.value)}
                required
                value={newCooperativeName}
              />
            </label>
            <label>
              <span>Description</span>
              <textarea
                onChange={(event) => setNewCooperativeDescription(event.target.value)}
                rows={3}
                value={newCooperativeDescription}
              />
            </label>
            <label>
              <span>Legal registered name</span>
              <input
                minLength={3}
                onChange={(event) => setNewCooperativeLegalName(event.target.value)}
                required
                value={newCooperativeLegalName}
              />
            </label>
            <label>
              <span>State registration number</span>
              <input
                minLength={3}
                onChange={(event) => setNewCooperativeRegistrationNumber(event.target.value)}
                required
                value={newCooperativeRegistrationNumber}
              />
            </label>
            <label>
              <span>TIN</span>
              <input
                minLength={3}
                onChange={(event) => setNewCooperativeTin(event.target.value)}
                required
                value={newCooperativeTin}
              />
            </label>
            <label>
              <span>Certificate of registration reference</span>
              <input
                minLength={3}
                onChange={(event) => setNewCooperativeCertificateReference(event.target.value)}
                placeholder="Mock reference — no file upload backend yet"
                required
                value={newCooperativeCertificateReference}
              />
            </label>
            <button className="primary-button" disabled={actionStatus !== "idle"} type="submit">
              {actionStatus === "cooperative" ? "Creating..." : "Create cooperative"}
            </button>
          </form>
          <section className="workflow-panel group-list">
            <div>
              <p className="metric-label">Cooperative list</p>
              <h2>{cooperatives.cooperatives.length} visible</h2>
            </div>
            <div className="group-items">
              {cooperatives.cooperatives.map((cooperative) => (
                <button
                  className={selectedCooperative?.cooperative.id === cooperative.id ? "group-item active" : "group-item"}
                  key={cooperative.id}
                  onClick={() => onSelectCooperative(cooperative.id)}
                  type="button"
                >
                  <span>
                    <strong>{cooperative.name}</strong>
                    <small>{cooperative.memberCount} member{cooperative.memberCount === 1 ? "" : "s"}</small>
                  </span>
                  <span className={`status-pill ${statusPillClass(cooperative.verificationStatus)}`}>
                    {cooperative.verificationStatus}
                  </span>
                </button>
              ))}
              {cooperatives.cooperatives.length === 0 ? (
                <div className="wallet-empty-state">No cooperatives yet. Create one to get started.</div>
              ) : null}
            </div>
          </section>
          <section className="workflow-panel group-detail">
            <div>
              <p className="metric-label">Cooperative detail</p>
              <h2>{selectedCooperative?.cooperative.name ?? "None selected"}</h2>
            </div>
            {selectedCooperative ? (
              <>
                <div className="status-list compact">
                  <div>
                    <span>Status</span>
                    <span className={`status-pill ${statusPillClass(selectedCooperative.cooperative.status)}`}>
                      {selectedCooperative.cooperative.status}
                    </span>
                  </div>
                  <div>
                    <span>Verification</span>
                    <span className={`status-pill ${statusPillClass(selectedCooperative.cooperative.verificationStatus)}`}>
                      {selectedCooperative.cooperative.verificationStatus}
                    </span>
                  </div>
                  <div>
                    <span>Registration No.</span>
                    <strong>{selectedCooperative.cooperative.registrationNumber}</strong>
                  </div>
                  <div>
                    <span>Members</span>
                    <strong>{selectedCooperative.cooperative.memberCount}</strong>
                  </div>
                  <div>
                    <span>Groups</span>
                    <strong>{selectedCooperative.groups.length}</strong>
                  </div>
                  <div>
                    <span>Your role</span>
                    <strong>{selectedCooperative.currentUser.isAdmin ? "Admin" : "Member"}</strong>
                  </div>
                </div>
                <div className="mini-section">
                  <p className="metric-label">Financial summary (across all groups)</p>
                  <div className="status-list compact">
                    <div>
                      <span>Active groups</span>
                      <strong>
                        {selectedCooperative.summary.activeGroups}/{selectedCooperative.summary.totalGroups}
                      </strong>
                    </div>
                    <div>
                      <span>Completed groups</span>
                      <strong>{selectedCooperative.summary.completedGroups}</strong>
                    </div>
                    <div>
                      <span>Active cycles</span>
                      <strong>{selectedCooperative.summary.activeCycles}</strong>
                    </div>
                    <div>
                      <span>Total collected</span>
                      <strong>NGN {selectedCooperative.summary.totalCollected.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span>Total paid out</span>
                      <strong>NGN {selectedCooperative.summary.totalPaidOut.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>
                <div className="mini-section">
                  <p className="metric-label">Members</p>
                  <div className="member-list">
                    {selectedCooperative.cooperative.members.map((member) => (
                      <div className="member-row" key={member.id}>
                        <span>
                          <strong>{member.name}</strong>
                          <small>{member.role}</small>
                        </span>
                        {selectedCooperative.currentUser.isAdmin && member.userId !== session.user.id ? (
                          <span className="inline-actions">
                            {member.role === "MEMBER" ? (
                              <button
                                className="ghost-button small-button"
                                disabled={actionStatus !== "idle"}
                                onClick={() => onPromoteCooperativeMember(member.id)}
                                type="button"
                              >
                                Promote to admin
                              </button>
                            ) : null}
                            <input
                              onChange={(event) =>
                                setGovernanceReasonDraft((current) => ({ ...current, [member.id]: event.target.value }))
                              }
                              placeholder="Reason (10+ chars)"
                              value={governanceReasonDraft[member.id] ?? ""}
                            />
                            {member.role === "ADMIN" ? (
                              <button
                                className="ghost-button small-button"
                                disabled={actionStatus !== "idle"}
                                onClick={() => onProposeCooperativeDemotion(member.id)}
                                type="button"
                              >
                                Propose demotion
                              </button>
                            ) : null}
                            <button
                              className="ghost-button small-button"
                              disabled={actionStatus !== "idle"}
                              onClick={() => onProposeCooperativeRemoval(member.id)}
                              type="button"
                            >
                              Propose removal
                            </button>
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mini-section">
                  <p className="metric-label">Governance proposals</p>
                  <div className="status-list compact">
                    {cooperativeProposals.proposals.map((proposal) => {
                      const targetMember = selectedCooperative.cooperative.members.find(
                        (member) => member.id === proposal.targetMemberId
                      );
                      const alreadyVoted = proposal.votes.some((vote) => vote.userId === session.user.id);
                      return (
                        <div key={proposal.id}>
                          <span>
                            <strong>
                              {proposal.type === "ADMIN_DEMOTION" ? "Demote" : "Remove"} {targetMember?.name ?? proposal.targetMemberId}
                            </strong>
                            <small> &middot; {proposal.reason}</small>
                            <small>
                              {" "}
                              &middot; {proposal.approveCount} approve / {proposal.rejectCount} reject (need {proposal.quorumRequired})
                            </small>
                          </span>
                          <span className={`status-pill ${statusPillClass(proposal.state)}`}>{proposal.state}</span>
                          {proposal.state === "OPEN" && selectedCooperative.currentUser.isAdmin && !alreadyVoted ? (
                            <span className="inline-actions">
                              <button
                                className="ghost-button small-button"
                                disabled={actionStatus !== "idle"}
                                onClick={() => onCastCooperativeProposalVote(proposal.id, "APPROVE")}
                                type="button"
                              >
                                Approve
                              </button>
                              <button
                                className="ghost-button small-button"
                                disabled={actionStatus !== "idle"}
                                onClick={() => onCastCooperativeProposalVote(proposal.id, "REJECT")}
                                type="button"
                              >
                                Reject
                              </button>
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                    {!cooperativeProposals.proposals.length ? (
                      <div className="wallet-empty-state">No governance proposals yet.</div>
                    ) : null}
                  </div>
                </div>
                {selectedCooperative.currentUser.isAdmin ? (
                  <form className="inline-form" onSubmit={onAddCooperativeMember}>
                    <label>
                      <span>Add member by email</span>
                      <input
                        onChange={(event) => setAddCooperativeMemberEmail(event.target.value)}
                        placeholder="member@assist.local"
                        required
                        type="email"
                        value={addCooperativeMemberEmail}
                      />
                    </label>
                    <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                      Add member
                    </button>
                  </form>
                ) : null}
                {selectedCooperative.currentUser.isAdmin ? (
                  <form className="inline-form" onSubmit={onBulkAddCooperativeMembers}>
                    <label>
                      <span>Bulk-add members (one per line: email,firstName,lastName,phone)</span>
                      <textarea
                        onChange={(event) => setBulkMembersText(event.target.value)}
                        placeholder="jane@assist.local,Jane,Doe,+2348010000001"
                        rows={4}
                        value={bulkMembersText}
                      />
                    </label>
                    <button className="ghost-button" disabled={actionStatus !== "idle"} type="submit">
                      Bulk-add members
                    </button>
                  </form>
                ) : null}
                {bulkMembersResults ? (
                  <div className="mini-section">
                    <p className="metric-label">Bulk-add results</p>
                    <div className="status-list compact">
                      {bulkMembersResults.map((result) => (
                        <div key={result.email}>
                          <span>
                            {result.email}
                            {result.temporaryPassword ? (
                              <small> &middot; temp password: {result.temporaryPassword}</small>
                            ) : null}
                            {result.reason ? <small> &middot; {result.reason}</small> : null}
                          </span>
                          <span className={`status-pill ${statusPillClass(result.status === "failed" ? "FAILED" : "COMPLETED")}`}>
                            {result.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedCooperative.currentUser.isAdmin ? (
                  <div className="mini-section">
                    <button className="ghost-button" disabled={actionStatus !== "idle"} onClick={onViewCooperativeAuditLogs} type="button">
                      View cooperative audit log
                    </button>
                    {cooperativeAuditLogs ? (
                      <div className="status-list compact">
                        {cooperativeAuditLogs.auditLogs.map((log) => (
                          <div key={log.id}>
                            <span>
                              {log.action}
                              <small>
                                {" "}
                                &middot; {log.actorName ?? "system"} &middot; {new Date(log.createdAt).toLocaleString()}
                              </small>
                            </span>
                          </div>
                        ))}
                        {cooperativeAuditLogs.auditLogs.length === 0 ? (
                          <div className="wallet-empty-state">No audit activity yet for this cooperative.</div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="mini-section">
                  <p className="metric-label">Groups under this cooperative</p>
                  {selectedCooperative.groups.length ? (
                    <div className="status-list compact">
                      {selectedCooperative.groups.map((group) => (
                        <div key={group.id}>
                          <span>{group.name}</span>
                          <strong>
                            {group.memberCount}/{group.memberCap} &middot; NGN {group.contributionAmount.toLocaleString()}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="wallet-empty-state">
                      No groups yet. Pick this cooperative in the "Cooperative" field when creating a group to attach it here.
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </section>
        </div>
        </>
        ) : null}
        {dashboardNotice ? <p className="dashboard-notice">{dashboardNotice}</p> : null}
        {dashboardError ? <p className="form-error dashboard-error">{dashboardError}</p> : null}
        </div>
      </section>
    );
  }

  return (
    <section className="auth-shell">
      <div className="auth-hero">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>Assist</strong>
            <small>Secure Infrastructure</small>
          </span>
        </div>
        <p className="eyebrow">Trust operations workspace</p>
        <h1>Financial trust infrastructure for Nigerian groups and cooperatives</h1>
        <div className="auth-proof-grid">
          <span>
            <strong>1000-pt ATS</strong>
            <small>Identity, reliability, community</small>
          </span>
          <span>
            <strong>Groups</strong>
            <small>Cycles, payouts, governance</small>
          </span>
          <span>
            <strong>Compliance</strong>
            <small>Audit trails and reports</small>
          </span>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-mode-tabs" aria-label="Authentication mode">
          <button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")} type="button">
            Sign in
          </button>
          <button className={authMode === "register" ? "active" : ""} onClick={() => setAuthMode("register")} type="button">
            Create account
          </button>
        </div>
        {authMode === "login" ? (
        <form className="auth-form" onSubmit={onSubmit}>
          <div>
            <p className="eyebrow">Welcome back</p>
            <h2>Sign in</h2>
          </div>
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
          <span>Password</span>
          <div className="password-field">
            <input
              autoComplete="current-password"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type={passwordVisible ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={passwordVisible ? "Hide password" : "Show password"}
              className="password-toggle"
              onClick={() => setPasswordVisible((visible) => !visible)}
              type="button"
            >
              {passwordVisible ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        {authNotice ? <p className="dashboard-notice compact-notice">{authNotice}</p> : null}
        <button className="primary-button" disabled={status === "submitting"} type="submit">
          {status === "submitting" ? "Signing in..." : "Sign in"}
        </button>
        </form>
        ) : (
        <form className="auth-form" onSubmit={onRegisterSubmit}>
          <div>
            <p className="eyebrow">Join the Trust Network</p>
            <h2>Choose account type</h2>
          </div>
          <div className="account-type-grid">
            {accountRoleOptions.map((option) => (
              <button
                className={selectedAccountRole === option.role ? "account-type-card active" : "account-type-card"}
                key={option.role}
                onClick={() => setSelectedAccountRole(option.role)}
                type="button"
              >
                <span className="account-type-icon">{option.symbol}</span>
                <strong>{option.title}</strong>
                <small>{option.description}</small>
              </button>
            ))}
          </div>
          <div className="form-row">
            <label>
              <span>First name</span>
              <input onChange={(event) => setFirstName(event.target.value)} required value={firstName} />
            </label>
            <label>
              <span>Last name</span>
              <input onChange={(event) => setLastName(event.target.value)} required value={lastName} />
            </label>
          </div>
          <label>
            <span>Email</span>
            <input autoComplete="email" inputMode="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
          <label>
            <span>Phone</span>
            <input inputMode="tel" onChange={(event) => setPhone(event.target.value)} required value={phone} />
          </label>
          <label>
            <span>Password</span>
            <input minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          {authNotice ? <p className="dashboard-notice compact-notice">{authNotice}</p> : null}
          <button className="primary-button" disabled={status === "submitting"} type="submit">
            {status === "submitting" ? "Creating account..." : "Continue"}
          </button>
        </form>
        )}
      </div>
    </section>
  );
}

function describeTransaction(transaction: { type: string; label?: string; providerReference: string | null }) {
  if (transaction.label) {
    return transaction.label;
  }
  const reference = transaction.providerReference ?? "";
  if (reference.startsWith("mock-deposit")) {
    return "Deposit";
  }
  if (reference.startsWith("mock-withdrawal")) {
    return "Withdrawal";
  }
  if (reference.startsWith("mock-payout")) {
    return "Payout";
  }
  if (reference.startsWith("mock-recovery")) {
    return "Recovery debit";
  }
  if (reference.startsWith("p2p-loan")) {
    return transaction.type === "CREDIT" ? "Lending payback received" : "Lending payback";
  }
  if (reference.startsWith("trade-credit")) {
    return transaction.type === "CREDIT" ? "Trade credit payment received" : "Trade credit payback";
  }
  return transaction.type === "CREDIT" ? "Credit" : "Debit";
}

const verificationTierOrderWeb = ["LEVEL_0", "LEVEL_1", "LEVEL_2", "LEVEL_3"];
const verificationTierCopyWeb: Record<string, { label: string; description: string }> = {
  LEVEL_0: { label: "Registered", description: "Basic account activation: email and phone confirmed." },
  LEVEL_1: { label: "Identity Verified", description: "Government ID and biometric checks complete." },
  LEVEL_2: { label: "Financial Profile", description: "Bank ownership confirmed and transaction history reviewed." },
  LEVEL_3: { label: "Trust Verified", description: "Earned through demonstrated financial conduct over time." }
};

function verificationTierLabel(level: string) {
  return verificationTierCopyWeb[level]?.label ?? "Registered";
}

function statusPillClass(status: string) {
  switch (status) {
    case "READY_TO_PAY":
    case "PAID":
    case "APPROVED":
    case "COMPLETED":
    case "ACTIVE":
      return "completed";
    case "COLLECTING":
    case "GRACE":
    case "PAYOUT_PENDING":
    case "OPEN":
    case "PENDING":
      return "pending";
    case "NEEDS_ATTENTION":
    case "MEMBER_EXIT_REVIEW":
    case "REJECTED":
    case "EXPIRED":
    case "FAILED":
    case "CANCELLED":
      return "failed";
    default:
      return "pending";
  }
}

function describeEnforcementMode(mode: string) {
  switch (mode) {
    case "LENIENT":
      return "Lenient (24h grace, small ATS penalty)";
    case "STRICT":
      return "Strict (no grace, immediate default, larger ATS penalty)";
    default:
      return "Standard (24h grace, medium ATS penalty)";
  }
}

function groupTrustPoolLabel(tier: string) {
  switch (tier) {
    case "PREMIUM_TRUST":
      return "High-Trust Pool";
    case "ENHANCED":
      return "Balanced Growth";
    default:
      return "Community Pool";
  }
}

function groupTrustRequirementLabel(tier: string) {
  switch (tier) {
    case "PREMIUM_TRUST":
      return "Tier 3 - Trust Verified Required";
    case "ENHANCED":
      return "Tier 2 - Financial Profile Required";
    default:
      return "Tier 1 - Basic Profile";
  }
}

function frequencySuffix(frequency: string) {
  switch (frequency) {
    case "DAILY":
      return "day";
    case "WEEKLY":
      return "wk";
    default:
      return "mo";
  }
}

function remainingUnscheduledMemberIds(
  groupDetail: GroupDetailResponse | null,
  groupCycles: CyclesListResponse
) {
  if (!groupDetail) {
    return [];
  }

  const scheduledUserIds = new Set(groupCycles.cycles.map((cycle) => cycle.recipientUserId));
  return groupDetail.members
    .filter((member) => member.status === "ACTIVE" && !scheduledUserIds.has(member.userId))
    .map((member) => member.userId);
}

function getGroupStartReadiness(selectedGroup: GroupDetailResponse | null) {
  if (!selectedGroup) {
    return {
      title: "Select a group",
      body: "Choose a group to see whether it can be started.",
      nextAction: "Select group"
    };
  }

  if (selectedGroup.group.status === "ACTIVE") {
    return {
      title: "Group is active",
      body: "Members can see contribution-cycle readiness on mobile.",
      nextAction: "Monitor collection"
    };
  }

  if (selectedGroup.group.status !== "OPEN") {
    return {
      title: "Group is not open",
      body: `Current status is ${selectedGroup.group.status}. Only open groups can be started.`,
      nextAction: "Open or recreate group"
    };
  }

  if (selectedGroup.members.length < 2) {
    return {
      title: "More members needed",
      body: "A group needs at least two active members before start can create cycle 1.",
      nextAction: "Invite or approve members"
    };
  }

  if (!selectedGroup.currentUser.isMember) {
    return {
      title: "Admin membership required",
      body: "The signed-in admin must be a group member/admin before this group can be started.",
      nextAction: "Use group admin account"
    };
  }

  return {
    title: "Ready to start",
    body: "Starting the group will activate it and create contribution cycle 1 for members.",
    nextAction: "Start group"
  };
}

function getAdminCycleReadiness(selectedGroup: GroupDetailResponse | null, cycleCount: number) {
  if (!selectedGroup) {
    return {
      title: "No group selected",
      body: "Select a group to view contribution cycles.",
      nextAction: "Select group"
    };
  }

  if (cycleCount > 0) {
    return {
      title: "Cycles available",
      body: "Use evaluate and payout actions as the cycle moves through collection.",
      nextAction: "Monitor cycle"
    };
  }

  if (selectedGroup.group.status === "OPEN") {
    return {
      title: "Cycle 1 not created yet",
      body: "Open groups do not have contribution cycles until the group is started.",
      nextAction: selectedGroup.members.length >= 2 ? "Start group" : "Invite or approve members"
    };
  }

  if (selectedGroup.group.status === "ACTIVE") {
    return {
      title: "Active group without cycle",
      body: "This group is active but no cycle is available. Refresh first; if this remains, cycle creation needs backend attention.",
      nextAction: "Refresh cycles"
    };
  }

  return {
    title: "No cycles yet",
    body: `Current group status is ${selectedGroup.group.status}.`,
    nextAction: "Prepare group"
  };
}
