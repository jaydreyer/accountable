/**
 * Stands in for supabase-js in the unit tests, so nothing reaches the network.
 * Every test starts signed in, and can sign out or change what signing in does.
 */

type Listener = (event: string, session: FakeSession | null) => void;
type FakeSession = { access_token: string };
type SignInReply = { data: { session: FakeSession | null }; error: (Error & { status?: number }) | null };

export const TEST_TOKEN = "test-access-token";

export const fakeAuth = {
  session: { access_token: TEST_TOKEN } as FakeSession | null,
  /** Set to make getSession fail as a renewal does with no connection: the session stays kept. */
  sessionError: null as Error | null,
  listeners: new Set<Listener>(),
  /** What the next sign-in answers. A function can wait or throw. */
  signInReply: (): Promise<SignInReply> =>
    Promise.resolve({ data: { session: { access_token: TEST_TOKEN } }, error: null }),
  signIns: [] as { email: string; password: string }[],
  signOuts: [] as { scope?: string }[],

  emit(event: string) {
    this.listeners.forEach((listener) => listener(event, this.session));
  },
};

/** Puts the stand-in back as every test expects to find it: signed in. */
export function resetFakeAuth() {
  fakeAuth.signInReply = () => Promise.resolve({ data: { session: { access_token: TEST_TOKEN } }, error: null });
  fakeAuth.signIns = [];
  fakeAuth.signOuts = [];
  fakeAuth.sessionError = null;
  fakeAuth.session = { access_token: TEST_TOKEN };
  fakeAuth.emit("SIGNED_IN");
}

export function signOutForTest() {
  fakeAuth.session = null;
  fakeAuth.emit("SIGNED_OUT");
}

export class FakeAuthApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
  }
}

export const supabaseStub = {
  isAuthApiError: (error: unknown) => error instanceof FakeAuthApiError,
  createClient: () => ({
    auth: {
      onAuthStateChange(listener: Listener) {
        fakeAuth.listeners.add(listener);
        listener("INITIAL_SESSION", fakeAuth.session);
        return { data: { subscription: { unsubscribe: () => fakeAuth.listeners.delete(listener) } } };
      },
      async getSession() {
        if (fakeAuth.sessionError) return { data: { session: null }, error: fakeAuth.sessionError };
        return { data: { session: fakeAuth.session }, error: null };
      },
      async signInWithPassword(credentials: { email: string; password: string }) {
        fakeAuth.signIns.push(credentials);
        const reply = await fakeAuth.signInReply();
        if (reply.data.session) {
          fakeAuth.session = reply.data.session;
          fakeAuth.emit("SIGNED_IN");
        }
        return reply;
      },
      async signOut(options: { scope?: string } = {}) {
        fakeAuth.signOuts.push(options);
        signOutForTest();
        return { error: null };
      },
    },
  }),
};
