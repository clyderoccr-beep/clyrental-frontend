import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Spinner } from '../components/AppShell';

export default function Book() {
  const router = useRouter();

  useEffect(() => {
    if (!router.isReady) return;
    router.replace({ pathname: '/complete-profile', query: router.query });
  }, [router.isReady]);

  return <section className="shell"><Spinner label="Checking booking access..."/></section>;
}
