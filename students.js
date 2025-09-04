// admin_app/screens/AdminStudents.js
import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, Alert, ActivityIndicator, Linking,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import {
  collection, onSnapshot, query, where, orderBy,
  doc, setDoc, updateDoc, serverTimestamp,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  sendPasswordResetEmail, createUserWithEmailAndPassword,
} from "firebase/auth";

import { firestore } from "../firebase";
import { getSecondaryAuth } from "../firebase"; // secondaryAuth zarur

export default function AdminStudents() {
  /** -------- FORM (Create) -------- */
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [teacherId, setTeacherId] = useState(""); // ixtiyoriy bog'lash
  const [creating, setCreating] = useState(false);

  /** -------- LIST -------- */
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  /** -------- INLINE RESET -------- */
  const [resetInline, setResetInline] = useState(null); // { uid, email }
  const [newPwd, setNewPwd] = useState("");

  const unsubRef = useRef(null);

  /** -------- Cloud Functions (ixtiyoriy, bo'lsa) -------- */
  const functions = getFunctions();
  const createStudentAccount = httpsCallable(functions, "createStudentAccount");
  const resetStudentPassword = httpsCallable(functions, "resetStudentPassword");
  const setStudentStatusFn = httpsCallable(functions, "setStudentStatus");
  const deleteStudentAccount = httpsCallable(functions, "deleteStudentAccount");

  /** -------- LISTEN (status != 'deleted' ni clientda filtrlaymiz) -------- */
  useEffect(() => {
    const qRef = query(
      collection(firestore, "users"),
      where("role", "==", "student"),
      orderBy("createdAt", "desc")
    );

    unsubRef.current = onSnapshot(
      qRef,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setList(rows.filter(r => r.status !== "deleted")); // client-side filter
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        Alert.alert("Xatolik", err?.message || "Ro‘yxatni o‘qib bo‘lmadi");
      }
    );

    return () => unsubRef.current && unsubRef.current();
  }, []);

  /** -------- CREATE -------- */
  const handleCreate = async () => {
    if (!email || !password) return Alert.alert("Xato", "Email va parol kiriting");
    if (!email.includes("@")) return Alert.alert("Xato", "Email noto‘g‘ri");
    if (password.length < 6) return Alert.alert("Xato", "Parol kamida 6 ta belgi");
    setCreating(true);

    try {
      // 1) Avval Cloud Function bilan (mavjud bo'lsa)
      try {
        await createStudentAccount({
          email: email.trim(),
          password,
          fullName: (fullName || "").trim(),
          teacherId: (teacherId || "").trim() || null,
        });
      } catch {
        // 2) Fallback: secondaryAuth orqali clientdan yaratamiz
        const secondary = getSecondaryAuth();
        const cred = await createUserWithEmailAndPassword(secondary, email.trim(), password);
        const newUser = cred.user;

        await setDoc(doc(firestore, "users", newUser.uid), {
          email: email.trim(),
          role: "student",
          studentAuthUid: newUser.uid,
          status: "active",
          fullName: (fullName || "").trim(),
          teacherId: (teacherId || "").trim() || null,
          createdAt: serverTimestamp(),
          createdBy: "admin",
        });
      }

      setEmail(""); setPassword(""); setFullName(""); setTeacherId("");
      Alert.alert("OK", "Student yaratildi ✅");
    } catch (e) {
      Alert.alert("Xato", e?.message || "Student yaratishda xatolik");
    } finally {
      setCreating(false);
    }
  };

  /** -------- RESET-LINK (Cloud Function shart emas) -------- */
  const sendResetLink = async (student) => {
    setBusyId(student.id);
    try {
      const secondary = getSecondaryAuth();
      await sendPasswordResetEmail(secondary, student.email);
      Alert.alert("OK", "Parolni tiklash havolasi yuborildi ✅");
    } catch (e) {
      Alert.alert("Xato", e?.message || "Havola yuborilmadi");
    } finally {
      setBusyId(null);
    }
  };

  /** -------- INLINE PAROL O'RNATISH (Cloud Function bo'lsa) -------- */
  const openInlineReset = (student) => {
    setResetInline({ uid: student.id, email: student.email });
    setNewPwd("");
  };
  const doSetNewPassword = async () => {
    if (!resetInline) return;
    if (!newPwd || newPwd.length < 6) return Alert.alert("Xato", "Parol kamida 6 ta belgi");
    setBusyId(resetInline.uid);
    try {
      await resetStudentPassword({ uid: resetInline.uid, mode: "set", newPassword: newPwd });
      Alert.alert("OK", "Parol yangilandi ✅");
      setResetInline(null);
      setNewPwd("");
    } catch (e) {
      Alert.alert(
        "Eslatma",
        "To‘g‘ridan-to‘g‘ri parol o‘rnatish uchun Cloud Function kerak. Hozircha email reset-havolasini yuborish mumkin.",
        [
          { text: "Bekor", style: "cancel" },
          {
            text: "Reset-link yuborish",
            onPress: () => sendResetLink({ id: resetInline.uid, email: resetInline.email }),
          },
        ]
      );
    } finally {
      setBusyId(null);
    }
  };

  /** -------- DISABLE / ENABLE -------- */
  const toggleDisable = async (student) => {
    const target = student.status === "disabled" ? "active" : "disabled";
    setBusyId(student.id);
    try {
      // Cloud Function bo'lsa: Auth disable + Firestore status
      await setStudentStatusFn({ uid: student.id, status: target });
    } catch (e) {
      // fallback: faqat Firestore
      try {
        await setDoc(
          doc(firestore, "users", student.id),
          { status: target, updatedAt: serverTimestamp() },
          { merge: true }
        );
        Alert.alert("Ogohlantirish", "Cloud Function ishlamadi. Faqat Firestore yangilandi.");
      } catch (e2) {
        Alert.alert("Xato", e2?.message || "Status yangilanmadi");
      }
    } finally {
      setBusyId(null);
    }
  };

  /** -------- DELETE -------- */
  const confirmDelete = (student) => {
    Alert.alert(
      "O‘chirish",
      `${student.email} akkauntini o‘chirasizmi? Auth’dan ham o‘chadi (agar Cloud Function yoqilgan bo‘lsa).`,
      [
        { text: "Bekor", style: "cancel" },
        { text: "Ha, o‘chirish", style: "destructive", onPress: () => doDelete(student) },
      ]
    );
  };
  const doDelete = async (student) => {
    setBusyId(student.id);
    try {
      await deleteStudentAccount({ uid: student.id });
      Alert.alert("OK", "Student o‘chirildi ✅");
    } catch (e) {
      // fallback: soft-delete
      try {
        await updateDoc(doc(firestore, "users", student.id), {
          status: "deleted",
          deletedAt: serverTimestamp(),
        });
        Alert.alert("OK", "Student soft-delete qilindi ✅");
      } catch (e2) {
        Alert.alert("Xato", e2?.message || "O‘chirishda xato");
      }
    } finally {
      setBusyId(null);
    }
  };

  /** -------- ITEM -------- */
  const renderItem = ({ item }) => {
    const isBusy = busyId === item.id;
    const disabled = item.status === "disabled";

    return (
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: "#111827" }}>
            {item.fullName || "Student"}
          </Text>
          <Text style={{ color: "#6B7280", marginTop: 2 }}>{item.email}</Text>
          <View style={styles.chipsRow}>
            <View style={[styles.chip, disabled ? styles.chipDisabled : styles.chipActive]}>
              <Text style={[styles.chipText, disabled ? { color: "#991B1B" } : { color: "#065F46" }]}>
                {disabled ? "Disabled" : "Active"}
              </Text>
            </View>
            {!!item.createdAt?.toDate && (
              <View style={[styles.chip, { backgroundColor: "#EEF2FF" }]}>
                <MaterialCommunityIcons name="calendar" size={12} color="#374151" />
                <Text style={[styles.chipText, { color: "#374151" }]}>
                  {"  "}{item.createdAt.toDate().toLocaleDateString()}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* reset-link */}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => sendResetLink(item)}
          disabled={isBusy}
        >
          {isBusy ? <ActivityIndicator /> : (
            <MaterialCommunityIcons name="email-lock" size={20} color="#0D47A1" />
          )}
        </TouchableOpacity>

        {/* inline set password */}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => openInlineReset(item)}
          disabled={isBusy}
        >
          <MaterialCommunityIcons name="key-change" size={20} color="#0D47A1" />
        </TouchableOpacity>

        {/* disable/enable */}
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: disabled ? "#FEF2F2" : "#ECFDF5" }]}
          onPress={() => toggleDisable(item)}
          disabled={isBusy}
        >
          <MaterialCommunityIcons
            name={disabled ? "account-check" : "account-cancel"}
            size={20}
            color={disabled ? "#065F46" : "#B91C1C"}
          />
        </TouchableOpacity>

        {/* delete */}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => confirmDelete(item)}
          disabled={isBusy}
        >
          <MaterialCommunityIcons name="delete" size={20} color="#B91C1C" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Admin • Students</Text>

      {/* CREATE CARD */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Yangi student yaratish</Text>

        <TextInput
          placeholder="student@example.com"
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
          value={fullName}
          onChangeText={setFullName}
          style={styles.input}
        />
        <TextInput
          placeholder="Teacher UID (ixtiyoriy)"
          value={teacherId}
          onChangeText={setTeacherId}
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
              <Text style={styles.btnPrimaryText}>Create student</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* LIST */}
      <Text style={styles.section}>Studentlar</Text>
      {loading ? (
        <View style={{ paddingVertical: 16, alignItems: "center" }}>
          <ActivityIndicator />
        </View>
      ) : list.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={{ color: "#6B7280" }}>Hozircha student yo‘q.</Text>
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(it) => it.id}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={renderItem}
        />
      )}

      {/* INLINE RESET */}
      {resetInline && (
        <View style={styles.inlineReset}>
          <Text style={{ fontWeight: "800", color: "#111827" }}>
            Yangi parol • {resetInline.email}
          </Text>
          <View style={styles.resetBox}>
            <TextInput
              placeholder="Yangi parol"
              secureTextEntry
              value={newPwd}
              onChangeText={setNewPwd}
              style={styles.input}
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
              <TouchableOpacity
                style={styles.btnGhost}
                onPress={() => setResetInline(null)}
              >
                <Text style={{ fontWeight: "700", color: "#111827" }}>Bekor</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnPrimary, busyId === resetInline.uid && { opacity: 0.6 }]}
                onPress={doSetNewPassword}
                disabled={busyId === resetInline.uid}
              >
                {busyId === resetInline?.uid ? (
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

  // create
  card: { backgroundColor: "#fff", padding: 12, borderRadius: 12 },
  cardTitle: { fontWeight: "800", marginBottom: 8, color: "#111827" },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1, borderColor: "#E5E7EB",
    borderRadius: 10, padding: 10, marginTop: 8, color: "#111827",
  },
  btnPrimary: {
    backgroundColor: "#0D47A1",
    borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14,
    marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start",
  },
  btnPrimaryText: { color: "#fff", fontWeight: "700" },

  // list
  section: { marginTop: 12, marginBottom: 6, fontSize: 16, fontWeight: "800", color: "#111827" },
  row: {
    backgroundColor: "#fff",
    borderRadius: 12, padding: 12, flexDirection: "row", alignItems: "center",
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 8,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "#EEF2FF", marginLeft: 8,
  },
  chipsRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9999, flexDirection: "row", alignItems: "center" },
  chipActive: { backgroundColor: "#ECFDF5" },
  chipDisabled: { backgroundColor: "#FEF2F2" },
  chipText: { fontSize: 12, fontWeight: "700" },

  emptyBox: { backgroundColor: "#fff", borderRadius: 12, padding: 16, alignItems: "center" },

  // inline reset
  inlineReset: { marginTop: 12, backgroundColor: "#fff", borderRadius: 12, padding: 12 },
  resetBox: { marginTop: 8 },
  btnGhost: { backgroundColor: "#f3f4f6", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14 },
});
