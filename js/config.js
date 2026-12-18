/* Trade Desk settings.
   Accounts turn on when both Supabase values are filled in. Leave them empty and the site
   works exactly as before: practice and lessons saved in the browser only.

   supabaseUrl:     Supabase → Project Settings → API → Project URL
   supabaseAnonKey: Supabase → Project Settings → API → the "anon" / "publishable" key.
                    This key is made to be public: it ships in every visitor's browser, and the
                    row level security rules in supabase/schema.sql keep each person's data private.
                    Never put the "service_role" / "secret" key here.
   google:          true once Google sign-in is switched on in Supabase → Authentication → Providers.
   supportEmail:    your support address, shown on the legal pages. */
window.TD_CONFIG = {
  supabaseUrl: 'https://bbpsribfbuxfppyoxhnh.supabase.co',
  supabaseAnonKey: 'sb_publishable_KMMcUlQ8fu58WybsuxTU7g_09amrFH4',
  google: false,
  // Where people can reach you (shown on the Terms and Privacy pages). Fill in once you have an
  // address at your own domain, e.g. support@yourdomain.com. Empty = a link to the GitHub page.
  supportEmail: "",
};
