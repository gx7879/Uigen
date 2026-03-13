import { describe, test, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth } from "@/hooks/use-auth";
import * as actions from "@/actions";
import * as getProjectsAction from "@/actions/get-projects";
import * as createProjectAction from "@/actions/create-project";
import * as anonTracker from "@/lib/anon-work-tracker";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/actions", () => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@/actions/get-projects", () => ({
  getProjects: vi.fn(),
}));

vi.mock("@/actions/create-project", () => ({
  createProject: vi.fn(),
}));

vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: vi.fn(),
  clearAnonWork: vi.fn(),
}));

describe("useAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    test("isLoading starts as false", () => {
      const { result } = renderHook(() => useAuth());
      expect(result.current.isLoading).toBe(false);
    });

    test("exposes signIn, signUp, and isLoading", () => {
      const { result } = renderHook(() => useAuth());
      expect(typeof result.current.signIn).toBe("function");
      expect(typeof result.current.signUp).toBe("function");
      expect(typeof result.current.isLoading).toBe("boolean");
    });
  });

  describe("signIn", () => {
    test("sets isLoading to true during sign in and false after", async () => {
      let resolveSignIn!: (value: any) => void;
      const signInPromise = new Promise((resolve) => { resolveSignIn = resolve; });
      vi.mocked(actions.signIn).mockReturnValue(signInPromise as any);

      const { result } = renderHook(() => useAuth());

      let pendingCall!: Promise<any>;
      act(() => {
        pendingCall = result.current.signIn("test@example.com", "password");
      });

      expect(result.current.isLoading).toBe(true);

      await act(async () => {
        resolveSignIn({ success: false });
        await pendingCall;
      });

      expect(result.current.isLoading).toBe(false);
    });

    test("returns result from signIn action", async () => {
      const mockResult = { success: false, error: "Invalid credentials" };
      vi.mocked(actions.signIn).mockResolvedValue(mockResult);

      const { result } = renderHook(() => useAuth());

      let returnValue;
      await act(async () => {
        returnValue = await result.current.signIn("test@example.com", "wrongpassword");
      });

      expect(returnValue).toEqual(mockResult);
    });

    test("calls signIn action with email and password", async () => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: false });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "mypassword");
      });

      expect(actions.signIn).toHaveBeenCalledWith("user@example.com", "mypassword");
    });

    test("does not call handlePostSignIn when sign in fails", async () => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: false, error: "Invalid credentials" });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("test@example.com", "wrong");
      });

      expect(anonTracker.getAnonWorkData).not.toHaveBeenCalled();
      expect(getProjectsAction.getProjects).not.toHaveBeenCalled();
    });

    test("isLoading is false even if signIn throws", async () => {
      vi.mocked(actions.signIn).mockRejectedValue(new Error("network error"));

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("test@example.com", "password").catch(() => {});
      });

      expect(result.current.isLoading).toBe(false);
    });
  });

  describe("signUp", () => {
    test("sets isLoading to true during sign up and false after", async () => {
      let resolveSignUp!: (value: any) => void;
      const signUpPromise = new Promise((resolve) => { resolveSignUp = resolve; });
      vi.mocked(actions.signUp).mockReturnValue(signUpPromise as any);

      const { result } = renderHook(() => useAuth());

      let pendingCall!: Promise<any>;
      act(() => {
        pendingCall = result.current.signUp("new@example.com", "password123");
      });

      expect(result.current.isLoading).toBe(true);

      await act(async () => {
        resolveSignUp({ success: false });
        await pendingCall;
      });

      expect(result.current.isLoading).toBe(false);
    });

    test("returns result from signUp action", async () => {
      const mockResult = { success: false, error: "Email already registered" };
      vi.mocked(actions.signUp).mockResolvedValue(mockResult);

      const { result } = renderHook(() => useAuth());

      let returnValue;
      await act(async () => {
        returnValue = await result.current.signUp("existing@example.com", "password123");
      });

      expect(returnValue).toEqual(mockResult);
    });

    test("calls signUp action with email and password", async () => {
      vi.mocked(actions.signUp).mockResolvedValue({ success: false });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signUp("new@example.com", "newpassword");
      });

      expect(actions.signUp).toHaveBeenCalledWith("new@example.com", "newpassword");
    });

    test("does not call handlePostSignIn when sign up fails", async () => {
      vi.mocked(actions.signUp).mockResolvedValue({ success: false, error: "Email already registered" });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signUp("existing@example.com", "password");
      });

      expect(anonTracker.getAnonWorkData).not.toHaveBeenCalled();
    });

    test("isLoading is false even if signUp throws", async () => {
      vi.mocked(actions.signUp).mockRejectedValue(new Error("network error"));

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signUp("new@example.com", "password").catch(() => {});
      });

      expect(result.current.isLoading).toBe(false);
    });
  });

  describe("handlePostSignIn — with anonymous work", () => {
    const anonWork = {
      messages: [{ role: "user", content: "hello" }],
      fileSystemData: { "/App.jsx": { type: "file", content: "export default () => <div/>" } },
    };

    beforeEach(() => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(anonWork);
      vi.mocked(createProjectAction.createProject).mockResolvedValue({ id: "anon-project-1" } as any);
    });

    test("creates a project from anon work and redirects to it", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(createProjectAction.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: anonWork.messages,
          data: anonWork.fileSystemData,
        })
      );
      expect(mockPush).toHaveBeenCalledWith("/anon-project-1");
    });

    test("clears anon work after creating project", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(anonTracker.clearAnonWork).toHaveBeenCalled();
    });

    test("does not call getProjects when anon work exists", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(getProjectsAction.getProjects).not.toHaveBeenCalled();
    });

    test("project name includes current time", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      const callArg = vi.mocked(createProjectAction.createProject).mock.calls[0][0];
      expect(callArg.name).toMatch(/^Design from /);
    });

    test("also works after successful signUp", async () => {
      vi.mocked(actions.signUp).mockResolvedValue({ success: true });

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signUp("new@example.com", "password123");
      });

      expect(createProjectAction.createProject).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith("/anon-project-1");
    });
  });

  describe("handlePostSignIn — no anonymous work, existing projects", () => {
    beforeEach(() => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
      vi.mocked(getProjectsAction.getProjects).mockResolvedValue([
        { id: "proj-1", name: "Project 1" },
        { id: "proj-2", name: "Project 2" },
      ] as any);
    });

    test("redirects to most recent project", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(mockPush).toHaveBeenCalledWith("/proj-1");
    });

    test("does not create a new project", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(createProjectAction.createProject).not.toHaveBeenCalled();
    });
  });

  describe("handlePostSignIn — no anonymous work, no existing projects", () => {
    beforeEach(() => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
      vi.mocked(getProjectsAction.getProjects).mockResolvedValue([]);
      vi.mocked(createProjectAction.createProject).mockResolvedValue({ id: "new-project-99" } as any);
    });

    test("creates a new project and redirects to it", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      expect(createProjectAction.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: [],
          data: {},
        })
      );
      expect(mockPush).toHaveBeenCalledWith("/new-project-99");
    });

    test("new project name matches 'New Design #<number>' pattern", async () => {
      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      const callArg = vi.mocked(createProjectAction.createProject).mock.calls[0][0];
      expect(callArg.name).toMatch(/^New Design #\d+$/);
    });
  });

  describe("handlePostSignIn — anon work with empty messages", () => {
    test("does not create project from anon work when messages array is empty", async () => {
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue({
        messages: [],
        fileSystemData: {},
      });
      vi.mocked(getProjectsAction.getProjects).mockResolvedValue([
        { id: "existing-proj" } as any,
      ]);

      const { result } = renderHook(() => useAuth());

      await act(async () => {
        await result.current.signIn("user@example.com", "password");
      });

      // Falls through to getProjects path since messages.length === 0
      expect(getProjectsAction.getProjects).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith("/existing-proj");
    });
  });
});
