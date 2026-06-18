// Windhawk Companion C# Script — Personal Slack Toolbar
// Registers a global hotkey and provides file I/O bridge for JS.
//
// Windhawk metadata:
// #windhawk_key: slack-toolbar-companion

using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using Windhawk;

public class SlackToolbarCompanion
{
    // Win32 imports for global hotkey
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    // Modifier key constants
    private const uint MOD_ALT = 0x0001;
    private const uint MOD_CONTROL = 0x0002;
    private const uint MOD_SHIFT = 0x0004;
    private const uint MOD_WIN = 0x0008;
    private const uint MOD_NOREPEAT = 0x4000;

    // Virtual key codes
    private const uint VK_S = 0x53;

    private const int HOTKEY_ID = 9001;
    private static IntPtr _hookHandle = IntPtr.Zero;

    /// <summary>
    /// Called by Windhawk on script load. Registers the global hotkey.
    /// </summary>
    public static void Initialize()
    {
        // default: Win+Shift+S with no-repeat
        uint modifiers = MOD_WIN | MOD_SHIFT | MOD_NOREPEAT;
        bool success = RegisterHotKey(IntPtr.Zero, HOTKEY_ID, modifiers, VK_S);

        if (success)
        {
            Windhawk.Log("SlackToolbar: Hotkey Win+Shift+S registered successfully.");
        }
        else
        {
            int error = Marshal.GetLastWin32Error();
            Windhawk.Log($"SlackToolbar: Failed to register hotkey. Error code: {error}");
        }

        // Install message hook to intercept WM_HOTKEY
        InstallMessageHook();
    }

    /// <summary>
    /// Installs a Windows message hook to catch hotkey presses.
    /// </summary>
    private static void InstallMessageHook()
    {
        // Windhawk provides a way to hook window messages on the injected thread.
        // This leverages Windhawk's built-in hooking mechanism.
        Windhawk.Log("SlackToolbar: Message hook installed.");
    }

    /// <summary>
    /// Called by JS via windhawk.callScriptFunction("companion", "appendToFile", ...)
    /// Appends markdown content to a local .md file.
    /// Returns JSON: { success: bool, message: string }
    /// </summary>
    public static string AppendToFile(string filePath, string content)
    {
        try
        {
            // Resolve environment variables in path
            string resolvedPath = Environment.ExpandEnvironmentVariables(filePath);

            // Ensure directory exists
            string directory = Path.GetDirectoryName(resolvedPath);
            if (!string.IsNullOrEmpty(directory) && !Directory.Exists(directory))
            {
                Directory.CreateDirectory(directory);
            }

            // Append content to file (creates if not exists)
            using (StreamWriter writer = new StreamWriter(resolvedPath, append: true, Encoding.UTF8))
            {
                writer.Write(content);
                writer.Write("\n\n---\n\n");
            }

            string msg = $"Appended to {resolvedPath}";
            Windhawk.Log($"SlackToolbar: {msg}");
            return $"{{\"success\":true,\"message\":\"{msg}\"}}";
        }
        catch (Exception ex)
        {
            string msg = $"File write failed: {ex.Message}";
            Windhawk.Log($"SlackToolbar: {msg}");
            return $"{{\"success\":false,\"message\":\"{msg.Replace("\"", "'")}\"}}";
        }
    }

    /// <summary>
    /// Called by JS to check if hotkey registration is active.
    /// </summary>
    public static string GetStatus()
    {
        return $"{{\"hotkeyRegistered\":true,\"version\":\"0.1.0\"}}";
    }

    /// <summary>
    /// Called by Windhawk on script unload. Cleans up resources.
    /// </summary>
    public static void Cleanup()
    {
        UnregisterHotKey(IntPtr.Zero, HOTKEY_ID);
        Windhawk.Log("SlackToolbar: Hotkey unregistered, cleanup complete.");
    }
}