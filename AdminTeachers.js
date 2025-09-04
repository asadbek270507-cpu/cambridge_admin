// admin_app/screens/AdminTeachers.js
import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, Linking, ActivityIndicator,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  collection, onSnapshot, query, where,
  doc, setDoc, serverTimestamp,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { firestore, getSecondaryAuth } from "../firebase";

export default function AdminTeachers() {
  // --- form ---
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);

  // --- list ---
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  // inline new password
  const [resetPwdFor, setResetPwdFor] = useState(null);
  const [newPwd, setNewPwd] = useState("");

  const unsubRef = useRef(null);

  // Cloud Functions (agar deploy qilinmagan bo‘lsa, fallback ishlaydi)
  const functions = getFunctions();
  const createTeacherCF = httpsCallable(functions, "createTeacherAccount");
  const resetTeacherPassword = httpsCallable(functions, "resetTeacherPassword");
  const setTeacherStatusFn = httpsCallable(functions, "setTeacherStatus");
  const deleteTeacherAccount = httpsCallable(functions, "deleteTeacherAccount");

  // ===== LISTEN (index talab qilmaydi) =====
  useEffect(() => {
    const qRef = query(collection(firestore, "users"), where("role", "==", "teacher"));
    unsubRef.current = onSnapshot(
      qRef,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        // status!=deleted ni clientda filtrlaymiz, so‘ng createdAt bo‘yicha kamayish tartibida sort
        rows.sort((a, b) => (b?.createdAt?.seconds || 0) - (a?.createdAt?.seconds || 0));
        setList(rows.filter((r) => r.status !== "deleted"));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        Alert.alert("Xato", err?.message || "Ro‘yxatni o‘qib bo‘lmadi");
      }
    );
    return () => unsubRef.current && unsubRef.current();
  }, []);

  // ===== CREATE (CF -> fallback: secondary auth) =====
  const handleCreate = async () => {
    if (!email || !password) return Alert.alert("Xato", "Email va parol kiriting");
    if (password.length < 6) return Alert.alert("Xato", "Parol kamida 6 ta belgi bo‘lsin");

    setCreating(true);
    const em = email.trim();
    const name = (displayName || "").trim();

    try {
      // 1) Callable orqali (agar deploy qilingan bo‘lsa)
      await createTeacherCF({ email: em, password, displayName: name });
      Alert.alert("OK", "Teacher yaratildi ✅");
    } catch (e) {
      const msg = String(e?.message || "");
      const looksNotFound =
        msg.includes("not found") ||
        msg.includes("unimplemented") ||
        msg.includes("Function") && msg.includes("failed to find");
      if (!looksNotFound) {
        // boshqa xato — to‘xtaymiz
        setCreating(false);
        return Alert.alert("Xato", msg || "Teacher yaratishda xatolik");
      }

      // 2) Fallback: secondary auth orqali yaratib, users ga yozamiz
      try {
        const secondary = getSecondaryAuth();
        const cred = await createUserWithEmailAndPassword(secondary, em, password);
        const uid = cred.user.uid;

        await setDoc(doc(firestore, "users", uid), {
          email: em,
          role: "teacher",
          status: "active",
          displayName: name,
          createdAt: serverTimestamp(),
          createdBy: "admin-app",
        }, { merge: true });

        Alert.alert("OK", "Teacher yaratildi ✅ (fallback)");
      } catch (ee) {
        return Alert.alert("Xato", ee?.message || "Fallback yaratishda xato");
      }
    } finally {
      setEmail(""); setPassword(""); setDisplayName("");
      setCreating(false);
    }
  };

  // ===== RESET-LINK =====
  const sendResetLink = async (t) => {
    setBusyId(t.id);
    try {
      const res = await resetTeacherPassword({ uid: t.id, mode: "email" });
      const link = res?.data?.link;
      if (link) {
        Alert.alert("Link tayyor", "Brauzerda ochaymi?", [
          { text: "Yo‘q", style: "cancel" },
          { text: "Ochish", onPress: () => Linking.openURL(link).catch(() => {}) },
        ]);
      } else {
        Alert.alert("OK", "Reset-link yuborildi.");
      }
    } catch (e) {
      Alert.alert("Xato", "Reset-link uchun Cloud Function kerak (deploy qiling).");
    } finally {
      setBusyId(null);
    }
  };

  // ===== INLINE SET PASSWORD =====
  const startInlineSetPwd = (t) => { setResetPwdFor({ uid: t.id, email: t.email }); setNewPwd(""); };
  const doSetNewPassword = async () => {
    if (!resetPwdFor) return;
    if (!newPwd || newPwd.length < 6) return Alert.alert("Xato", "Parol kamida 6 ta belgi");
    setBusyId(resetPwdFor.uid);
    try {
      await resetTeacherPassword({ uid: resetPwdFor.uid, mode: "set", newPassword: newPwd });
      setResetPwdFor(null); setNewPwd("");
      Alert.alert("OK", "Parol yangilandi ✅");
    } catch {
      Alert.alert("Xato", "Parolni bevosita o‘rnatish uchun Cloud Function talab qilinadi.");
    } finally {
      setBusyId(null);
    }
  };

  // ===== DISABLE / ENABLE =====
  const toggleDisable = async (t) => {
    const next = t.status === "disabled" ? "active" : "disabled";
    setBusyId(t.id);
    try {
      await setTeacherStatusFn({ uid: t.id, status: next });
    } catch {
      Alert.alert("Xato", "Disable/Enable uchun Cloud Function talab qilinadi.");
    } finally {
      setBusyId(null);
    }
  };

  // ===== DELETE =====
  const confirmDelete = (t) => {
    Alert.alert("O‘chirish", `${t.email} akkauntini o‘chirasizmi?`, [
      { text: "Bekor", style: "cancel" },
      { text: "Ha, o‘chirish", style: "destructive", onPress: () => doDelete(t) },
    ]);
  };
  const doDelete = async (t) => {
    setBusyId(t.id);
    try {
      await deleteTeacherAccount({ uid: t.id });
      Alert.alert("OK", "Teacher o‘chirildi ✅");
    } catch {
      Alert.alert("Xato", "To‘liq o‘chirish uchun Cloud Function talab qilinadi.");
    } finally {
      setBusyId(null);
    }
  };

  // ===== ITEM =====
  const renderItem = ({ item }) => {
    const disabled = item.status === "disabled";
    return (
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: "#111827" }}>
            {item.displayName || "Teacher"}
          </Text>
          <Text style={{ color: "#6B7280", marginTop: 2 }}>{item.email}</Text>
          <View style={styles.chipsRow}>
            <View style={[styles.chip, disabled ? styles.chipDisabled : styles.chipActive]}>
              <Text style={[styles.chipText, { color: disabled ? "#991B1B" : "#065F46" }]}>
                {disabled ? "Disabled" : "Active"}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.iconBtn} onPress={() => sendResetLink(item)} disabled={busyId === item.id}>
          {busyId === item.id ? <ActivityIndicator/> : <MaterialCommunityIcons name="email-lock" size={20} color="#0D47A1" />}
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={() => startInlineSetPwd(item)} disabled={busyId === item.id}>
          <MaterialCommunityIcons name="key-change" size={20} color="#0D47A1" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: disabled ? "#FEF2F2" : "#ECFDF5" }]}
          onPress={() => toggleDisable(item)}
          disabled={busyId === item.id}
        >
          <MaterialCommunityIcons
            name={disabled ? "account-check" : "account-cancel"}
            size={20}
            color={disabled ? "#065F46" : "#B91C1C"}
          />
        </TouchableOpacity>

        <TouchableOpacity style={styles.iconBtn} onPress={() => confirmDelete(item)} disabled={busyId === item.id}>
          <MaterialCommunityIcons name="delete" size={20} color="#B91C1C" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Admin • Teachers</Text>

      {/* CREATE */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Yangi teacher yaratish</Text>
        <TextInput
          placeholder="teacher@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
        />
        <TextInput
          placeholder="Parol (≥ 6)"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={styles.input}
        />
        <TextInput
          placeholder="Ism (ixtiyoriy)"
          value={displayName}
          onChangeText={setDisplayName}
          style={styles.input}
        />
        <TouchableOpacity
          style={[styles.btnPrimary, creating && { opacity: 0.6 }]}
          onPress={handleCreate}
          disabled={creating}
        >
          {creating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <MaterialCommunityIcons name="account-plus" size={18} color="#fff" />
              <Text style={styles.btnPrimaryText}>Create teacher</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <Text style={styles.section}>Teacherlar</Text>
      {loading ? (
        <View style={{ paddingVertical: 16, alignItems: "center" }}>
          <ActivityIndicator />
        </View>
      ) : list.length === 0 ? (
        <View style={styles.emptyBox}><Text style={{ color: "#6B7280" }}>Hozircha teacher yo‘q.</Text></View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(it) => it.id}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={renderItem}
        />
      )}

      {/* INLINE SET PASSWORD */}
      {resetPwdFor && (
        <View style={styles.inlineReset}>
          <Text style={{ fontWeight: "800", color: "#111827" }}>
            Yangi parol • {resetPwdFor.email}
          </Text>
          <View style={styles.resetBox}>
            <TextInput
              placeholder="Yangi parol"
              secureTextEntry
              style={styles.input}
              value={newPwd}
              onChangeText={setNewPwd}
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
              <TouchableOpacity style={styles.btnGhost} onPress={() => setResetPwdFor(null)}>
                <Text style={{ fontWeight: "700", color: "#111827" }}>Bekor</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnPrimary, busyId === resetPwdFor?.uid && { opacity: 0.6 }]}
                onPress={doSetNewPassword}
                disabled={busyId === resetPwdFor?.uid}
              >
                {busyId === resetPwdFor?.uid ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="content-save" size={18} color="#fff" />
                    <Text style={styles.btnPrimaryText}>Saqlash</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#F3F4F6" },
  title: { fontSize: 20, fontWeight: "800", marginBottom: 10, color: "#111827" },
  card: { backgroundColor: "#fff", padding: 12, borderRadius: 12 },
  cardTitle: { fontWeight: "800", marginBottom: 8, color: "#111827" },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, padding: 10, marginTop: 8, color: "#111827" },
  btnPrimary: { backgroundColor: "#0D47A1", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" },
  btnPrimaryText: { color: "#fff", fontWeight: "700" },
  section: { marginTop: 12, marginBottom: 6, fontSize: 16, fontWeight: "800", color: "#111827" },
  row: { backgroundColor: "#fff", borderRadius: 12, padding: 12, flexDirection: "row", alignItems: "center" },
  iconBtn: { width: 40, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF", marginLeft: 8 },
  chipsRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9999, flexDirection: "row", alignItems: "center" },
  chipActive: { backgroundColor: "#ECFDF5" },
  chipDisabled: { backgroundColor: "#FEF2F2" },
  chipText: { fontSize: 12, fontWeight: "700" },
  emptyBox: { backgroundColor: "#fff", borderRadius: 12, padding: 16, alignItems: "center" },
  inlineReset: { marginTop: 12, backgroundColor: "#fff", borderRadius: 12, padding: 12 },
  resetBox: { marginTop: 8 },
  btnGhost: { backgroundColor: "#f3f4f6", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
});
