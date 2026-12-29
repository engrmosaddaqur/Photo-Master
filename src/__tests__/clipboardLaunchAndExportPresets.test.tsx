// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  extractImageFilesFromClipboardEvent,
  useClipboardImagePaste,
} from '../hooks/useClipboardImagePaste';
import { usePwaFileLaunchQueue } from '../hooks/usePwaFileLaunchQueue';
import {
  BUILTIN_EXPORT_PRESETS,
  deleteCustomExportPreset,
  loadCustomExportPresets,
  saveCustomExportPreset,
} from '../services/exportPresetsStore';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Clipboard Paste, PWA LaunchQueue, Export Presets & Panel Error Recovery', () => {
  it('extracts image files on paste and ignores editable inputs and text-only clipboard', () => {
    const imgFile = new File(['abc'], 'shot.png', { type: 'image/png' });
    const extracted = extractImageFilesFromClipboardEvent({
      clipboardData: {
        items: [
          {
            kind: 'file',
            type: 'image/png',
            getAsFile: () => imgFile,
          },
          {
            kind: 'string',
            type: 'text/plain',
            getAsFile: () => null,
          },
        ],
        files: [],
      } as unknown as DataTransfer,
    });
    expect(extracted).toEqual([imgFile]);

    const onPaste = vi.fn();
    const Host: React.FC = () => {
      useClipboardImagePaste(onPaste);
      return <input aria-label="Text Field" />;
    };
    render(<Host />);

    // Paste targeting an input should be ignored
    const input = screen.getByLabelText('Text Field');
    const inputEvt = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(inputEvt, 'clipboardData', {
      value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => imgFile }], files: [] },
    });
    input.dispatchEvent(inputEvt);
    expect(onPaste).not.toHaveBeenCalled();

    // Paste targeting window should deliver the image file
    const winEvt = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(winEvt, 'clipboardData', {
      value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => imgFile }], files: [] },
    });
    window.dispatchEvent(winEvt);
    expect(onPaste).toHaveBeenCalledTimes(1);
    expect(onPaste).toHaveBeenCalledWith([imgFile]);
  });

  it('consumes OS-launched files from window.launchQueue cleanly', async () => {
    const launchedFile = new File(['{}'], 'project.pmd', { type: 'application/json' });
    type ConsumerFn = (params: { files?: Array<{ getFile: () => Promise<File> }> }) => Promise<void>;
    let registeredConsumer: ConsumerFn | null = null;
    const origLaunchQueue = (window as unknown as { launchQueue?: unknown }).launchQueue;

    (window as unknown as { launchQueue: { setConsumer: (fn: ConsumerFn) => void } }).launchQueue = {
      setConsumer: (fn) => {
        registeredConsumer = fn;
      },
    };

    try {
      const onLaunch = vi.fn();
      const Host: React.FC = () => {
        usePwaFileLaunchQueue(onLaunch);
        return null;
      };
      render(<Host />);

      expect(registeredConsumer).not.toBeNull();
      await registeredConsumer!({
        files: [{ getFile: async () => launchedFile }],
      });

      await waitFor(() => {
        expect(onLaunch).toHaveBeenCalledTimes(1);
        expect(onLaunch).toHaveBeenCalledWith([launchedFile]);
      });
    } finally {
      (window as unknown as { launchQueue?: unknown }).launchQueue = origLaunchQueue;
    }
  });

  it('saves, updates, validates, and deletes custom Export Presets via safeStorage', () => {
    expect(BUILTIN_EXPORT_PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(loadCustomExportPresets()).toEqual([]);

    const bad = saveCustomExportPreset({
      name: '   ',
      format: 'webp',
      quality: 85,
      dimPresetId: 'original',
      filenameTemplate: '{name}',
      dpi: 72,
      transparentBg: false,
      outputSharpen: false,
    });
    expect(bad.saved).toBeNull();
    expect(bad.error).toMatch(/preset name/i);

    const added = saveCustomExportPreset({
      name: 'Blog Hero',
      format: 'webp',
      quality: 82,
      dimPresetId: 'original',
      filenameTemplate: '{name}-blog',
      dpi: 72,
      transparentBg: false,
      outputSharpen: true,
    });
    expect(added.saved?.name).toBe('Blog Hero');
    expect(loadCustomExportPresets()).toHaveLength(1);

    // Updating same name replaces in place without creating duplicates
    const updated = saveCustomExportPreset({
      name: 'blog hero',
      format: 'png',
      quality: 100,
      dimPresetId: 'original',
      filenameTemplate: '{name}-hero',
      dpi: 300,
      transparentBg: true,
      outputSharpen: false,
    });
    expect(updated.presets).toHaveLength(1);
    expect(updated.presets[0].format).toBe('png');

    const afterDelete = deleteCustomExportPreset(updated.saved!.id);
    expect(afterDelete).toHaveLength(0);
  });

  it('isolates a crashing panel behind CanvasErrorBoundary and recovers without affecting siblings', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const FlakyPanel: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
      if (shouldThrow) throw new Error('Simulated GPU context loss');
      return <div>Panel Healthy</div>;
    };

    const Harness: React.FC = () => {
      const [broken, setBroken] = useState(true);
      return (
        <div>
          <div>Sibling Workspace Safe</div>
          <CanvasErrorBoundary compact label="Test Panel" onRecover={() => setBroken(false)}>
            <FlakyPanel shouldThrow={broken} />
          </CanvasErrorBoundary>
        </div>
      );
    };

    render(<Harness />);
    expect(screen.getByText('Sibling Workspace Safe')).toBeTruthy();
    expect(screen.getByTestId('canvas-error-boundary')).toBeTruthy();
    expect(screen.getByText(/Test Panel paused safely/i)).toBeTruthy();
    expect(screen.getByText(/Simulated GPU context loss/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Recover View/i }));
    expect(screen.getByText('Panel Healthy')).toBeTruthy();
  });
});
