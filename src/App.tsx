import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { useState, useEffect, useRef, useCallback } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types/types";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";

const RECENT_FILES_KEY = "gldraw-recent-files";
const MAX_RECENT_FILES = 10;

interface RecentFile {
  path: string;
  name: string;
  timestamp: number;
}

export default function App() {
  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);
  const [currentFilePath, setCurrentFilePath] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const isSavingRef = useRef(false);
  const isLoadingRef = useRef(false);

  // Load recent files from localStorage
  useEffect(() => {
    const saved = localStorage.getItem(RECENT_FILES_KEY);
    if (saved) {
      try {
        setRecentFiles(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse recent files:", e);
      }
    }
  }, []);

  // Save recent files to localStorage
  const addRecentFile = (path: string) => {
    const name = path.split("/").pop() || path;
    const newRecent: RecentFile = { path, name, timestamp: Date.now() };

    const updated = [
      newRecent,
      ...recentFiles.filter((f) => f.path !== path),
    ].slice(0, MAX_RECENT_FILES);

    setRecentFiles(updated);
    localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(updated));
  };

  // Handle file open
  const handleOpen = useCallback(async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          {
            name: "Excalidraw",
            extensions: ["excalidraw"],
          },
        ],
      });

      if (selected && typeof selected === "string") {
        const content = await invoke<string>("read_file", { path: selected });
        const sceneData = JSON.parse(content);

        if (excalidrawAPI) {
          isLoadingRef.current = true;
          excalidrawAPI.updateScene({
            elements: sceneData.elements || [],
            appState: sceneData.appState || {},
          });
        }

        setCurrentFilePath(selected);
        setHasUnsavedChanges(false);
        addRecentFile(selected);

        // Keep isLoadingRef true briefly to ignore onChange events from updateScene
        setTimeout(() => {
          isLoadingRef.current = false;
        }, 100);
      }
    } catch (error) {
      console.error("Failed to open file:", error);
      alert(`Failed to open file: ${error}`);
      isLoadingRef.current = false;
    }
  }, [excalidrawAPI, recentFiles]);

  // Handle save as (needs to be defined before handleSave since handleSave calls it)
  const handleSaveAs = useCallback(async () => {
    if (!excalidrawAPI) return;

    try {
      const selected = await save({
        filters: [
          {
            name: "Excalidraw",
            extensions: ["excalidraw"],
          },
        ],
        defaultPath: currentFilePath || undefined,
      });

      if (selected) {
        isSavingRef.current = true;
        const elements = excalidrawAPI.getSceneElements();
        const appState = excalidrawAPI.getAppState();
        const content = JSON.stringify({
          elements,
          appState: {
            viewBackgroundColor: appState.viewBackgroundColor,
            gridSize: appState.gridSize,
          },
        }, null, 2);

        await invoke("save_file", { path: selected, content });
        setCurrentFilePath(selected);
        setHasUnsavedChanges(false);
        addRecentFile(selected);
        // Keep isSavingRef true for a short time to ignore onChange
        setTimeout(() => {
          isSavingRef.current = false;
        }, 100);
      }
    } catch (error) {
      console.error("Failed to save file:", error);
      alert(`Failed to save file: ${error}`);
      isSavingRef.current = false;
    }
  }, [excalidrawAPI, currentFilePath, recentFiles]);

  // Handle save
  const handleSave = useCallback(async () => {
    if (!excalidrawAPI) return;

    try {
      if (currentFilePath) {
        // Save to existing file
        isSavingRef.current = true;
        const elements = excalidrawAPI.getSceneElements();
        const appState = excalidrawAPI.getAppState();
        const content = JSON.stringify({
          elements,
          appState: {
            viewBackgroundColor: appState.viewBackgroundColor,
            gridSize: appState.gridSize,
          },
        }, null, 2);

        await invoke("save_file", { path: currentFilePath, content });
        setHasUnsavedChanges(false);
        // Keep isSavingRef true for a short time to ignore onChange
        setTimeout(() => {
          isSavingRef.current = false;
        }, 100);
      } else {
        // No current file, use Save As
        await handleSaveAs();
      }
    } catch (error) {
      console.error("Failed to save file:", error);
      alert(`Failed to save file: ${error}`);
      isSavingRef.current = false;
    }
  }, [excalidrawAPI, currentFilePath, handleSaveAs]);

  // Handle new file
  const handleNew = useCallback(async () => {
    if (hasUnsavedChanges) {
      const confirmed = confirm(
        "You have unsaved changes. Do you want to discard them?"
      );
      if (!confirmed) return;
    }

    if (excalidrawAPI) {
      isLoadingRef.current = true;
      excalidrawAPI.resetScene();
    }
    setCurrentFilePath(null);
    setHasUnsavedChanges(false);

    // Keep isLoadingRef true briefly to ignore onChange events from resetScene
    setTimeout(() => {
      isLoadingRef.current = false;
    }, 100);
  }, [excalidrawAPI, hasUnsavedChanges]);

  // Handle recent file open
  const handleOpenRecent = useCallback(async (path: string) => {
    try {
      const content = await invoke<string>("read_file", { path });
      const sceneData = JSON.parse(content);

      if (excalidrawAPI) {
        isLoadingRef.current = true;
        excalidrawAPI.updateScene({
          elements: sceneData.elements || [],
          appState: sceneData.appState || {},
        });
      }

      setCurrentFilePath(path);
      setHasUnsavedChanges(false);
      addRecentFile(path);

      // Keep isLoadingRef true briefly to ignore onChange events from updateScene
      setTimeout(() => {
        isLoadingRef.current = false;
      }, 100);
    } catch (error) {
      console.error("Failed to open recent file:", error);
      alert(`Failed to open file: ${error}`);
      isLoadingRef.current = false;
    }
  }, [excalidrawAPI, recentFiles]);

  // Track changes
  useEffect(() => {
    if (!excalidrawAPI) return;

    // Listen for changes
    const unsubscribe = excalidrawAPI.onChange(() => {
      // Don't mark as unsaved if we're currently saving or loading
      if (isSavingRef.current || isLoadingRef.current) return;

      if (excalidrawAPI.getSceneElements().length > 0) {
        setHasUnsavedChanges(true);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [excalidrawAPI]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "S") {
        e.preventDefault();
        handleSaveAs();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "o") {
        e.preventDefault();
        handleOpen();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "n") {
        e.preventDefault();
        handleNew();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSave, handleSaveAs, handleOpen, handleNew]);

  // Update window title
  useEffect(() => {
    const updateWindowTitle = async () => {
      const fileName = currentFilePath
        ? currentFilePath.split("/").pop() || "Untitled"
        : "Untitled";
      const title = `${fileName}${hasUnsavedChanges ? " *" : ""} - gldraw`;

      try {
        await getCurrentWindow().setTitle(title);
      } catch (error) {
        console.error("Failed to set window title:", error);
      }
    };

    updateWindowTitle();
  }, [currentFilePath, hasUnsavedChanges]);

  const fileName = currentFilePath
    ? currentFilePath.split("/").pop() || "Untitled"
    : "Untitled";

  // Determine keyboard shortcut symbols based on platform
  const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const cmdKey = isMac ? "⌘" : "Ctrl+";
  const shiftKey = isMac ? "⇧" : "Shift+";

  return (
    <div className="app" style={{ height: "100vh" }}>
      <Excalidraw
        excalidrawAPI={(api) => setExcalidrawAPI(api)}
        name={`${fileName}${hasUnsavedChanges ? " *" : ""}`}
      >
        <MainMenu>
          <MainMenu.Group title="File">
            <MainMenu.Item
              onSelect={(e) => {
                handleNew();
                e.preventDefault();
              }}
              shortcut={`${cmdKey}N`}
            >
              New
            </MainMenu.Item>
            <MainMenu.Item
              onSelect={(e) => {
                handleOpen();
                e.preventDefault();
              }}
              shortcut={`${cmdKey}O`}
            >
              Open
            </MainMenu.Item>
            <MainMenu.Item
              onSelect={(e) => {
                handleSave();
                e.preventDefault();
              }}
              shortcut={`${cmdKey}S`}
            >
              Save{hasUnsavedChanges && " *"}
            </MainMenu.Item>
            <MainMenu.Item
              onSelect={(e) => {
                handleSaveAs();
                e.preventDefault();
              }}
              shortcut={`${shiftKey}${cmdKey}S`}
            >
              Save As
            </MainMenu.Item>
          </MainMenu.Group>

          {recentFiles.length > 0 && (
            <MainMenu.Group title="Recent Files">
              {recentFiles.map((file) => (
                <MainMenu.Item
                  key={file.path}
                  onSelect={(e) => {
                    handleOpenRecent(file.path);
                    e.preventDefault();
                  }}
                >
                  {file.name}
                </MainMenu.Item>
              ))}
            </MainMenu.Group>
          )}

          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
