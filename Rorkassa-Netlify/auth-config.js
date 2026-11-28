/* Innlogging i Rørkassa (Supabase-prosjektet «rorkassa»).
   Nøkkelen under er en offentlig «publishable»-nøkkel. Den er laget for å ligge i nettsiden.
   Tom url slår av innloggingen, og appen virker da som før. */
window.RORKASSA_AUTH = {
  url: 'https://jzeulqqbkdnausbhzhmt.supabase.co',
  key: 'sb_publishable_mNM42FV2VuXZndlyX8aAgQ_nmPRTZ8V',
  // Offentlig VAPID-nøkkel for push-varsler til admin (versjon 8.7). Den private ligger i Supabase Vault.
  vapid: 'BBxtTM56Q8v8s1G-B3sPFupoJI8HtMumNuNgepNLwYnyEpnbQ8qGRpSplo4m_EB617LVjYGMms80KyyttuSohys'
};
