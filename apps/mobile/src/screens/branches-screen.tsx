import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { theme } from "../theme";

export type MobileBranch = {
  id: string;
  name: string;
  code: string | null;
  isPrimary: boolean;
  isActive: boolean;
  creditLimit: number | null;
};

export type MobileStaff = {
  id: string;
  name: string;
  loginId: string;
  contactPhone: string | null;
  role: "MANAGER" | "CASHIER";
  isActive: boolean;
  branchName: string;
};

export type MobileBranchReport = {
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

export type MobileBusinessReport = {
  scope: "OWNER" | "STAFF";
  branches: MobileBranchReport[];
  totals: Omit<MobileBranchReport, "branchId" | "branchName" | "isPrimary">;
};

export type MobileBranchApproval = {
  id: string;
  creditAmount: number;
  goodsDescription: string;
  buyerName: string;
  dueAt: string;
};

export type MobileActivityEvent = {
  id: string;
  label: string;
  actorName: string;
  branchName: string | null;
  createdAt: string;
};

const naira = (value: number) => `NGN ${Math.round(value).toLocaleString()}`;

export function BranchesScreen({
  report,
  branches,
  staff,
  approvals,
  activity,
  canManage,
  isSubmitting,
  notice,
  newLogin,
  onCreateBranch,
  onCreateStaff,
  onSaveLimit,
  onDeactivateStaff,
  onApprove,
  onReject
}: {
  report: MobileBusinessReport | null;
  branches: MobileBranch[];
  staff: MobileStaff[];
  approvals: MobileBranchApproval[];
  activity: MobileActivityEvent[];
  canManage: boolean;
  isSubmitting: boolean;
  notice: string | null;
  newLogin: string | null;
  onCreateBranch: (input: { name: string; code: string; creditLimit: string }) => void;
  onCreateStaff: (input: {
    firstName: string;
    lastName: string;
    contactPhone: string;
    password: string;
    branchId: string;
    role: "MANAGER" | "CASHIER";
  }) => void;
  onSaveLimit: (branchId: string, creditLimit: string) => void;
  onDeactivateStaff: (staffId: string) => void;
  onApprove: (agreementId: string) => void;
  onReject: (agreementId: string) => void;
}) {
  const [branchName, setBranchName] = useState("");
  const [branchLimit, setBranchLimit] = useState("");
  const [limitEdits, setLimitEdits] = useState<Record<string, string>>({});
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [staffForm, setStaffForm] = useState({ firstName: "", lastName: "", contactPhone: "", password: "" });
  const [staffBranchId, setStaffBranchId] = useState<string | null>(null);
  const [staffRole, setStaffRole] = useState<"MANAGER" | "CASHIER">("CASHIER");

  const activeStaffBranchId = staffBranchId ?? branches[0]?.id ?? "";
  const limitValue = (b: MobileBranch) => limitEdits[b.id] ?? (b.creditLimit == null ? "" : String(b.creditLimit));

  return (
    <View>
      <Text style={styles.title}>Branches</Text>
      <Text style={styles.subtitle}>
        {canManage ? "Every branch's performance, and your staff." : "Your branch at a glance."}
      </Text>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {newLogin ? (
        <View style={styles.loginCallout}>
          <Text style={styles.loginTitle}>New staff login</Text>
          <Text style={styles.loginBody}>Share with your staff — this is their login ID, not a personal email.</Text>
          <Text style={styles.loginCode}>{newLogin}</Text>
        </View>
      ) : null}

      {report && canManage ? (
        <View style={styles.totalsCard}>
          <Text style={styles.totalsEyebrow}>ALL BRANCHES · CUMULATIVE</Text>
          <View style={styles.totalsGrid}>
            <View style={styles.totalCell}><Text style={styles.totalLabel}>Branches</Text><Text style={styles.totalValue}>{report.branches.length}</Text></View>
            <View style={styles.totalCell}><Text style={styles.totalLabel}>Customers</Text><Text style={styles.totalValue}>{report.totals.customers}</Text></View>
            <View style={styles.totalCell}><Text style={styles.totalLabel}>Staff</Text><Text style={styles.totalValue}>{report.totals.staff}</Text></View>
            <View style={styles.totalCell}><Text style={styles.totalLabel}>Outstanding</Text><Text style={styles.totalValue}>{naira(report.totals.creditOutstanding)}</Text></View>
          </View>
        </View>
      ) : null}

      {canManage && report && report.branches.length > 1 ? (
        <>
          <Text style={styles.sectionTitle}>Branch leaderboard</Text>
          {[...report.branches]
            .map((b) => ({ name: b.branchName, volume: b.salesTotal + b.creditIssuedAmount }))
            .sort((a, b) => b.volume - a.volume)
            .map((b, i) => (
              <View key={b.name + i} style={styles.boardRow}>
                <Text style={styles.boardRank}>{["🥇", "🥈", "🥉"][i] ?? `#${i + 1}`}</Text>
                <Text style={styles.boardName}>{b.name}</Text>
                <Text style={styles.boardVolume}>{naira(b.volume)}</Text>
              </View>
            ))}
        </>
      ) : null}

      {canManage && approvals.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Awaiting your approval</Text>
          {approvals.map((a) => (
            <View key={a.id} style={styles.card}>
              <Text style={styles.approvalTitle}>{naira(a.creditAmount)} · {a.buyerName}</Text>
              <Text style={styles.staffMeta}>{a.goodsDescription} · due {new Date(a.dueAt).toLocaleDateString()}</Text>
              <View style={styles.choiceRow}>
                <Pressable disabled={isSubmitting} onPress={() => onApprove(a.id)} style={[styles.primaryButton, { flex: 1 }, isSubmitting && styles.disabled]}>
                  <Text style={styles.primaryButtonText}>Approve</Text>
                </Pressable>
                <Pressable disabled={isSubmitting} onPress={() => onReject(a.id)} style={[styles.secondaryButton, { flex: 1 }]}>
                  <Text style={styles.secondaryButtonText}>Decline</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </>
      ) : null}

      {report?.branches.map((branch) => (
        <View key={branch.branchId} style={styles.branchCard}>
          <View style={styles.branchHead}>
            <Text style={styles.branchName}>{branch.branchName}</Text>
            {branch.isPrimary ? <View style={styles.pill}><Text style={styles.pillText}>MAIN</Text></View> : null}
          </View>
          {[
            ["Customers", String(branch.customers)],
            ["Staff", String(branch.staff)],
            ["Sales issued", naira(branch.salesTotal)],
            ["Credit issued", `${branch.creditIssuedCount} · ${naira(branch.creditIssuedAmount)}`],
            ["Credit outstanding", naira(branch.creditOutstanding)],
            ["Overdue", naira(branch.creditOverdue)]
          ].map(([label, value]) => (
            <View key={label} style={styles.metricRow}>
              <Text style={styles.metricLabel}>{label}</Text>
              <Text style={styles.metricValue}>{value}</Text>
            </View>
          ))}
        </View>
      ))}

      {canManage ? (
        <>
          <Text style={styles.sectionTitle}>Branch credit limits</Text>
          {branches.map((branch) => (
            <View key={branch.id} style={styles.limitRow}>
              <Text style={styles.limitName}>{branch.name}</Text>
              <TextInput
                style={styles.limitInput}
                keyboardType="phone-pad"
                placeholder="No limit"
                placeholderTextColor={theme.outline}
                value={limitValue(branch)}
                onChangeText={(v) => setLimitEdits({ ...limitEdits, [branch.id]: v })}
              />
              <Pressable disabled={isSubmitting} onPress={() => onSaveLimit(branch.id, limitValue(branch))} style={styles.saveBtn}>
                <Text style={styles.saveBtnText}>Save</Text>
              </Pressable>
            </View>
          ))}

          <Text style={styles.sectionTitle}>Add a branch</Text>
          <View style={styles.card}>
            <TextInput style={styles.input} placeholder="Branch name (e.g. Surulere)" placeholderTextColor={theme.outline} value={branchName} onChangeText={setBranchName} />
            <TextInput style={styles.input} keyboardType="phone-pad" placeholder="Credit limit (NGN, optional)" placeholderTextColor={theme.outline} value={branchLimit} onChangeText={setBranchLimit} />
            <Pressable
              disabled={isSubmitting || branchName.trim().length < 2}
              onPress={() => {
                onCreateBranch({ name: branchName, code: "", creditLimit: branchLimit });
                setBranchName("");
                setBranchLimit("");
              }}
              style={[styles.primaryButton, (isSubmitting || branchName.trim().length < 2) && styles.disabled]}
            >
              <Text style={styles.primaryButtonText}>Add branch</Text>
            </Pressable>
          </View>

          <Text style={styles.sectionTitle}>Staff</Text>
          {staff.length === 0 ? (
            <Text style={styles.empty}>No staff yet. Add someone to run a branch.</Text>
          ) : (
            staff.map((member) => (
              <View key={member.id} style={styles.staffRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.staffName}>{member.name}</Text>
                  <Text style={styles.staffMeta}>{member.loginId} · {member.branchName}</Text>
                </View>
                {member.isActive ? (
                  <Pressable disabled={isSubmitting} onPress={() => onDeactivateStaff(member.id)} style={styles.deactivateBtn}>
                    <Text style={styles.deactivateText}>Disable</Text>
                  </Pressable>
                ) : (
                  <View style={styles.pill}><Text style={styles.pillText}>DISABLED</Text></View>
                )}
              </View>
            ))
          )}

          {!showStaffForm ? (
            <Pressable onPress={() => setShowStaffForm(true)} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Add staff login</Text>
            </Pressable>
          ) : (
            <View style={styles.card}>
              <TextInput style={styles.input} placeholder="First name" placeholderTextColor={theme.outline} value={staffForm.firstName} onChangeText={(v) => setStaffForm({ ...staffForm, firstName: v })} />
              <TextInput style={styles.input} placeholder="Last name" placeholderTextColor={theme.outline} value={staffForm.lastName} onChangeText={(v) => setStaffForm({ ...staffForm, lastName: v })} />
              <TextInput style={styles.input} keyboardType="phone-pad" placeholder="Contact phone (optional)" placeholderTextColor={theme.outline} value={staffForm.contactPhone} onChangeText={(v) => setStaffForm({ ...staffForm, contactPhone: v })} />
              <TextInput style={styles.input} secureTextEntry placeholder="Temp password (8+ chars)" placeholderTextColor={theme.outline} value={staffForm.password} onChangeText={(v) => setStaffForm({ ...staffForm, password: v })} />

              <Text style={styles.pickerLabel}>Branch</Text>
              <View style={styles.choiceRow}>
                {branches.map((b) => (
                  <Pressable key={b.id} onPress={() => setStaffBranchId(b.id)} style={[styles.choice, activeStaffBranchId === b.id && styles.choiceActive]}>
                    <Text style={[styles.choiceText, activeStaffBranchId === b.id && styles.choiceTextActive]}>{b.name}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.pickerLabel}>Role</Text>
              <View style={styles.choiceRow}>
                {(["CASHIER", "MANAGER"] as const).map((r) => (
                  <Pressable key={r} onPress={() => setStaffRole(r)} style={[styles.choice, staffRole === r && styles.choiceActive]}>
                    <Text style={[styles.choiceText, staffRole === r && styles.choiceTextActive]}>{r === "MANAGER" ? "Manager" : "Cashier"}</Text>
                  </Pressable>
                ))}
              </View>

              <Pressable
                disabled={isSubmitting || staffForm.password.length < 8 || !activeStaffBranchId}
                onPress={() => {
                  onCreateStaff({ ...staffForm, branchId: activeStaffBranchId, role: staffRole });
                  setStaffForm({ firstName: "", lastName: "", contactPhone: "", password: "" });
                  setShowStaffForm(false);
                }}
                style={[styles.primaryButton, (isSubmitting || staffForm.password.length < 8) && styles.disabled]}
              >
                <Text style={styles.primaryButtonText}>Create staff login</Text>
              </Pressable>
            </View>
          )}
        </>
      ) : null}

      {activity.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          {activity.map((event) => (
            <View key={event.id} style={styles.activityRow}>
              <View style={styles.activityDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.activityLabel}>{event.label}</Text>
                <Text style={styles.staffMeta}>
                  {event.actorName}
                  {event.branchName ? ` · ${event.branchName}` : ""} · {new Date(event.createdAt).toLocaleDateString()}
                </Text>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: theme.onSurface, fontSize: 24, fontWeight: "900" },
  subtitle: { color: theme.onSurfaceVariant, fontSize: 13, fontWeight: "700", marginTop: 4, marginBottom: 16 },
  totalsCard: { backgroundColor: theme.primary, borderRadius: 16, padding: 18, marginBottom: 14 },
  totalsEyebrow: { color: "#dbe6ff", fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  totalsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12 },
  totalCell: { minWidth: 70 },
  totalLabel: { color: "#dbe6ff", fontSize: 11, fontWeight: "700" },
  totalValue: { color: "#ffffff", fontSize: 20, fontWeight: "900", marginTop: 2 },
  branchCard: { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 14, padding: 16, marginBottom: 12 },
  branchHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  branchName: { color: theme.onSurface, fontSize: 16, fontWeight: "900" },
  pill: { backgroundColor: theme.primaryContainer, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { color: theme.primary, fontSize: 10, fontWeight: "900", letterSpacing: 0.4 },
  metricRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopColor: theme.outlineVariant, borderTopWidth: 1, paddingTop: 8, marginTop: 8 },
  metricLabel: { color: theme.onSurfaceVariant, fontSize: 13 },
  metricValue: { color: theme.onSurface, fontSize: 14, fontWeight: "800" },
  sectionTitle: { color: theme.onSurface, fontSize: 16, fontWeight: "900", marginTop: 10, marginBottom: 10 },
  card: { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10, marginBottom: 12 },
  input: { backgroundColor: theme.surface, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, color: theme.onSurface, fontSize: 14 },
  pickerLabel: { color: theme.onSurfaceVariant, fontSize: 12, fontWeight: "800", marginTop: 2 },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  choiceActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  choiceText: { color: theme.onSurface, fontSize: 13, fontWeight: "800" },
  choiceTextActive: { color: theme.onPrimary },
  primaryButton: { backgroundColor: theme.primary, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 48, marginTop: 4 },
  primaryButtonText: { color: theme.onPrimary, fontSize: 15, fontWeight: "900" },
  secondaryButton: { borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 46, marginBottom: 12 },
  secondaryButtonText: { color: theme.onSurface, fontSize: 14, fontWeight: "800" },
  staffRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  staffName: { color: theme.onSurface, fontSize: 14, fontWeight: "800" },
  staffMeta: { color: theme.onSurfaceVariant, fontSize: 12 },
  empty: { color: theme.onSurfaceVariant, fontSize: 13, marginBottom: 10 },
  notice: { color: theme.primary, fontSize: 13, fontWeight: "800", marginBottom: 10 },
  disabled: { opacity: 0.5 },
  limitRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  limitName: { flex: 1, color: theme.onSurface, fontSize: 14, fontWeight: "800" },
  limitInput: { width: 120, backgroundColor: theme.surface, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, minHeight: 40, color: theme.onSurface, fontSize: 13 },
  saveBtn: { backgroundColor: theme.primaryContainer, borderRadius: 10, paddingHorizontal: 12, minHeight: 40, alignItems: "center", justifyContent: "center" },
  saveBtnText: { color: theme.primary, fontWeight: "900", fontSize: 13 },
  deactivateBtn: { borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  deactivateText: { color: theme.onSurfaceVariant, fontWeight: "800", fontSize: 12 },
  approvalTitle: { color: theme.onSurface, fontSize: 15, fontWeight: "900" },
  loginCallout: { backgroundColor: theme.primaryContainer, borderRadius: 12, padding: 14, marginBottom: 12 },
  loginTitle: { color: theme.primary, fontSize: 14, fontWeight: "900" },
  loginBody: { color: theme.onSurfaceVariant, fontSize: 12, marginTop: 3, marginBottom: 8 },
  loginCode: { color: theme.onSurface, fontSize: 14, fontWeight: "800", backgroundColor: theme.surfaceContainerLowest, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, alignSelf: "flex-start" },
  boardRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  boardRank: { fontSize: 18, width: 30, textAlign: "center", fontWeight: "900" },
  boardName: { flex: 1, color: theme.onSurface, fontSize: 14, fontWeight: "800" },
  boardVolume: { color: theme.onSurface, fontSize: 14, fontWeight: "900" },
  activityRow: { flexDirection: "row", gap: 10, paddingVertical: 8 },
  activityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary, marginTop: 5 },
  activityLabel: { color: theme.onSurface, fontSize: 14, fontWeight: "800" }
});
