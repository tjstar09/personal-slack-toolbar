/**
 * @file Integration test stub for composer submission flow.
 *
 * These tests require a running Slack Desktop instance with Windhawk scripts
 * injected. They are NOT run in CI — they must be executed manually.
 *
 * To run:
 *   1. Start Slack Desktop
 *   2. Ensure Windhawk scripts are enabled
 *   3. Run: npx vitest run tests/integration/
 *
 * Prerequisites:
 *   - Slack Desktop running
 *   - Windhawk with slack-toolbar.user.js and slack-toolbar.companion.cs enabled
 *   - Config: sink type "local-md" with filePath pointing to a test file
 */

import { describe, it, expect } from 'vitest';

// These tests are skipped by default. Remove .skip to run manually.
describe.skip('Composer Submission Integration', () => {
  it('should inject the composer overlay into the DOM', async () => {
    // Wait for overlay to be present
    const checkExist = (selector, timeout = 5000) => {
      return new Promise((resolve) => {
        const start = Date.now();
        const check = () => {
          const el = document.querySelector(selector);
          if (el) return resolve(el);
          if (Date.now() - start > timeout) return resolve(null);
          setTimeout(check, 200);
        };
        check();
      });
    };

    const overlay = await checkExist('#slack-toolbar-overlay');
    expect(overlay).not.toBeNull();
  });

  it('should toggle the composer overlay when hotkey is triggered', () => {
    const overlay = document.getElementById('slack-toolbar-overlay');
    expect(overlay).not.toBeNull();

    // Simulate hotkey message
    if (typeof windhawk !== 'undefined' && windhawk.sendMessage) {
      windhawk.sendMessage('toggle-composer');
    }

    // After toggle, overlay should be visible
    const style = window.getComputedStyle(overlay);
    expect(style.display).toBe('block');
  });

  it('should submit content to local-md sink', async () => {
    const textarea = document.getElementById('slack-toolbar-textarea');
    expect(textarea).not.toBeNull();

    // Set test content
    textarea.value = '# Test Message\n\nThis is an **integration** test.';

    // Trigger input event for preview
    textarea.dispatchEvent(new Event('input'));

    // Click submit
    const submitBtn = document.getElementById('slack-toolbar-submit');
    expect(submitBtn).not.toBeNull();
    submitBtn.click();

    // Wait for submission
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Check toast notification appeared
    const toast = document.getElementById('slack-toolbar-toast');
    expect(toast).not.toBeNull();
    expect(toast.textContent).toContain('saved');
  });
});