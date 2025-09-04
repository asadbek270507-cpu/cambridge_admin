// hooks/useIsAdmin.js
import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, firestore } from '../firebase';

export default function useIsAdmin() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingAdmin, setLoadingAdmin] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) { setIsAdmin(false); setLoadingAdmin(false); return; }
      try {
        const snap = await getDoc(doc(firestore, 'admins', u.uid));
        setIsAdmin(snap.exists());
      } finally {
        setLoadingAdmin(false);
      }
    });
    return unsub;
  }, []);

  return { isAdmin, loadingAdmin };
}
