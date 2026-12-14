import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, userEvent, within } from '../test/render';
import { animations, fireResize, setMedia, setReducedMotion } from '../test/setup';
import { Work, type Project } from './work';

/** The page owns the choice, so the harness does too. */
function Harness({ start = 'noctis' as Project }) {
  const [project, setProject] = useState<Project>(start);
  return <Work project={project} onPick={setProject} />;
}

describe('Work rail', () => {
  it('offers the four slots as a tablist, opening on noctis', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((b) => b.textContent)).toEqual([
      '01Noctisproxy client',
      '02Aria2tdownload manager',
      '03chatrigcoding agent',
      '04Workshopwhat comes next',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('swaps the panel on a click', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'aria2t');
    expect(
      screen.getByText('gives the aria2 engine a proper interface', { exact: false }),
    ).toBeInTheDocument();
  });

  describe('on a phone', () => {
    const PHONE = '(max-width: 899px)';
    /** Where the pane's top edge is, as the viewport sees it. */
    const paneAt = (top: number) => {
      const pane = screen.getByRole('tabpanel').parentElement as HTMLElement;
      pane.getBoundingClientRect = () => ({ top }) as DOMRect;
      const into = vi.fn();
      pane.scrollIntoView = into;
      return into;
    };

    // Stacked, the rail sits above the pane, so a tap on its last rows swapped
    // content a screen below the finger that asked for it.
    it('brings the pane up when the rail sent it below the fold', async () => {
      setMedia(PHONE, true);
      render(<Harness />);
      const into = paneAt(700);
      await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
      expect(into).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
      setMedia(PHONE, false);
    });

    it('jumps rather than glides for a reader who asked for less motion', async () => {
      setMedia(PHONE, true);
      setReducedMotion(true);
      render(<Harness />);
      const into = paneAt(700);
      await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
      expect(into).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
      setReducedMotion(false);
      setMedia(PHONE, false);
    });

    it('leaves the page alone when the pane is already in view, or beside the rail', async () => {
      setMedia(PHONE, true);
      const { unmount } = render(<Harness />);
      const near = paneAt(200);
      await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
      expect(near).not.toHaveBeenCalled();
      unmount();

      setMedia(PHONE, false);
      render(<Harness />);
      const wide = paneAt(700);
      await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
      expect(wide).not.toHaveBeenCalled();
    });

    it('does not move the page for a choice made anywhere but the rail', () => {
      setMedia(PHONE, true);
      const { rerender } = render(<Work project="noctis" onPick={() => {}} />);
      const into = paneAt(700);
      rerender(<Work project="aria2t" onPick={() => {}} />);
      expect(into).not.toHaveBeenCalled();
      setMedia(PHONE, false);
    });
  });

  it('walks the rail with the arrow keys and wraps round', async () => {
    render(<Harness />);
    screen.getAllByRole('tab')[0].focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'aria2t');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'chatrig');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'next');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'noctis');
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'next');
  });

  it('jumps to either end on Home and End', async () => {
    render(<Harness />);
    screen.getAllByRole('tab')[0].focus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'next');
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'noctis');
  });

  // Only the open pane is in the document, so only its tab can point at it.
  it('names a controlled pane only on the tab whose pane exists', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((b) => b.getAttribute('aria-controls'))).toEqual(['noctis', null, null, null]);
  });

  it('leaves other keys to the browser', async () => {
    render(<Harness />);
    screen.getAllByRole('tab')[0].focus();
    await userEvent.keyboard('{PageDown}');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'noctis');
  });
});

describe('Work rail marker', () => {
  /** jsdom has no layout, so the rows are given boxes to be measured from. */
  function measure(container: HTMLElement, height = 78) {
    container.querySelectorAll<HTMLElement>('[role="tab"]').forEach((row, i) => {
      Object.defineProperty(row, 'offsetTop', {
        value: i * height,
        configurable: true,
      });
      Object.defineProperty(row, 'offsetHeight', {
        value: height,
        configurable: true,
      });
    });
  }
  const mark = (container: HTMLElement) => {
    const list = container.querySelector<HTMLElement>('.rail-list')!;
    return [list.style.getPropertyValue('--mark-y'), list.style.getPropertyValue('--mark-h')];
  };

  // The marker used to be a ::before on whichever row was selected, destroyed
  // on one row and created on another, so the selection teleported.
  it('travels to the row that is open', async () => {
    const { container } = render(<Harness />);
    measure(container);
    fireResize();
    expect(mark(container)).toEqual(['0px', '78']);
    await userEvent.click(screen.getByRole('tab', { name: /Workshop/ }));
    expect(mark(container)).toEqual(['234px', '78']);
  });

  // A row wraps its name at a narrow width, and the marker has to match its
  // length without waiting for the next selection.
  it('follows a row that changes height under it', () => {
    const { container } = render(<Harness />);
    measure(container, 78);
    fireResize();
    expect(mark(container)).toEqual(['0px', '78']);
    measure(container, 104);
    fireResize();
    expect(mark(container)).toEqual(['0px', '104']);
  });

  it('stays put when there is no open row to measure', () => {
    const { container } = render(<Harness />);
    const list = container.querySelector<HTMLElement>('.rail-list')!;
    list.querySelectorAll('[role="tab"]').forEach((r) => r.setAttribute('aria-selected', 'false'));
    expect(() => fireResize()).not.toThrow();
    expect(mark(container)).toEqual(['0px', '0']);
  });
});

describe('Work carousel', () => {
  const track = () => screen.getByRole('group', { name: 'Screens' });
  const shots = () => screen.getAllByRole('img').map((i) => i.getAttribute('src'));
  /** jsdom has no layout and no scrolling, so the track is given both. */
  function scrollable(width = 900) {
    const el = track();
    Object.defineProperty(el, 'clientWidth', { value: width, configurable: true });
    const by = vi.fn();
    el.scrollBy = by;
    return by;
  }

  // Every capture is in the document at once. There is no index, so nothing can
  // disagree about which one is showing.
  it('holds every screen the product has, each its own zoom target', () => {
    render(<Harness />);
    // The promo tile leads: it names the product and says what it refuses before
    // the reader is asked to read an interface.
    expect(shots()).toEqual([
      '/media/noctis-promo-light.webp',
      '/media/noctis-home-light.webp',
      '/media/noctis-routing-light.webp',
      '/media/noctis-settings-light.webp',
    ]);
    expect(screen.getAllByRole('button', { name: /Open the screenshot full size/ })).toHaveLength(
      4,
    );
  });

  // A scrolling region has to be reachable and named, or a keyboard reader
  // cannot get to what is inside it.
  it('is a named region the keyboard can enter', () => {
    render(<Harness />);
    expect(track()).toHaveAttribute('tabindex', '0');
    expect(track()).toHaveAccessibleName('Screens');
  });

  it('steps one capture at a time, in both directions', async () => {
    render(<Harness />);
    const by = scrollable();
    await userEvent.click(screen.getByRole('button', { name: 'Next screen' }));
    expect(by).toHaveBeenLastCalledWith({ left: 900, behavior: 'smooth' });
    await userEvent.click(screen.getByRole('button', { name: 'Previous screen' }));
    expect(by).toHaveBeenLastCalledWith({ left: -900, behavior: 'smooth' });
  });

  it('jumps rather than glides when the reader asked for reduced motion', async () => {
    setReducedMotion(true);
    render(<Harness />);
    const by = scrollable();
    await userEvent.click(screen.getByRole('button', { name: 'Next screen' }));
    expect(by).toHaveBeenLastCalledWith({ left: 900, behavior: 'auto' });
  });

  it('opens the capture that was clicked, not whichever one is current', async () => {
    render(<Harness />);
    await userEvent.click(screen.getAllByRole('button', { name: /Open the screenshot/ })[3]);
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Noctis · Settings');
  });

  it('tells the hairline how many there are', () => {
    render(<Harness />);
    expect(track().parentElement).toHaveStyle({ '--shots': '4' });
  });

  // The workshop has nothing to capture, so it has no track either.
  it('is absent from a pane with no captures', () => {
    render(<Harness start="next" />);
    expect(screen.queryByRole('group', { name: 'Screens' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next screen' })).toBeNull();
  });
});

describe('Work swap', () => {
  /** The translateY the pane entered from, or null if it did not animate. */
  const entry = () => {
    const a = animations.at(-1);
    return a ? String(a.keyframes[0].transform) : null;
  };

  // Choosing a product replaced the whole pane with no acknowledgement at all:
  // a different capture, name, sentence and set of facts simply appeared.
  it('acknowledges a swap, entering from the direction the rail moved', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    expect(entry()).toBe('translateY(10px)');
    await userEvent.click(screen.getByRole('tab', { name: /Noctis/ }));
    expect(entry()).toBe('translateY(-10px)');
  });

  // The animation rides a stable wrapper. Keying the pane on the product would
  // restart it cleanly but tear the whole carousel out of the document and put
  // a fresh one back, which flashes.
  it('runs on a wrapper that survives the swap', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    const target = animations.at(-1)?.target as HTMLElement;
    expect(target).toContainElement(screen.getAllByRole('img')[0]);
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', '/media/aria2t-promo-light.webp');
    await userEvent.click(screen.getByRole('tab', { name: /Noctis/ }));
    expect(animations.at(-1)?.target).toBe(target);
  });

  it('lands on an already-visible resting state, so a failed script hides nothing', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    expect(animations.at(-1)?.keyframes.at(-1)).toEqual({
      opacity: 1,
      transform: 'none',
    });
  });

  it('is a routine state change, not a focal entrance', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    const { duration, easing } = animations.at(-1)!.options;
    expect(duration).toBeLessThanOrEqual(300);
    // The same curve the page's entrances use, read from the same token.
    expect(easing).toBe('ease-out');
  });

  it('says nothing on first paint, because nothing was replaced', () => {
    render(<Harness />);
    expect(animations).toHaveLength(0);
  });

  it('stays still when the reader asked for reduced motion', async () => {
    setReducedMotion(true);
    render(<Harness />);
    await userEvent.click(screen.getByRole('tab', { name: /Aria2t/ }));
    expect(animations).toHaveLength(0);
    // The swap still happened; only its motion did not.
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'aria2t');
  });
});

describe('Work panes', () => {
  it('gives noctis its capture, its own line and three places to go', () => {
    render(<Harness />);
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', '/media/noctis-promo-light.webp');
    expect(screen.getByText('multi-engine proxy client')).toBeInTheDocument();
    // The product's own page is the button across the card; the rest keep the
    // row under the line.
    const lead = screen.getByRole('link', { name: /Project page/ });
    expect(lead).toHaveAttribute('href', 'https://noctis.c0nn3ct.info');
    expect(lead).toHaveClass('pane-cta');
    expect(screen.getByRole('link', { name: /Chrome Web Store/ })).toHaveAttribute(
      'href',
      'https://chromewebstore.google.com/detail/noctis/nmhobajopepdpihahepaddpdifdcenpn',
    );
    expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/c0nn3ct-info/noctis',
    );
  });

  it('gives aria2t its own capture and the two places it has', async () => {
    render(<Harness start="aria2t" />);
    const shot = screen.getAllByRole('img')[0];
    expect(shot).toHaveAttribute('src', '/media/aria2t-promo-light.webp');
    // Both products' captures are 1280x800 now, which is the pane's own 16/10,
    // so nothing is cropped and nothing is letterboxed.
    expect(shot).toHaveAttribute('height', '800');
    expect(screen.queryByRole('link', { name: /Chrome Web Store/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Project page/ })).toHaveAttribute(
      'href',
      'https://aria2t.c0nn3ct.info',
    );
  });

  // chatrig has no interface of its own to capture, so its pane holds the promo
  // tile alone, with no chevrons to step through a set of one and no readout
  // counting to one.
  it('gives chatrig its promo tile, its own line and the two places it has', () => {
    const { container } = render(<Harness start="chatrig" />);
    const shots = screen.getAllByRole('img');
    expect(shots).toHaveLength(1);
    expect(shots[0]).toHaveAttribute('src', '/media/chatrig-promo-light.webp');
    expect(shots[0]).toHaveAttribute('alt', 'chatrig · Overview');
    expect(screen.getByText('coding agent on AI web chats')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next screen/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Previous screen/ })).toBeNull();
    expect(container.querySelector('.shot-progress')).toBeNull();
    expect(screen.queryByRole('link', { name: /Chrome Web Store/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Project page/ })).toHaveAttribute(
      'href',
      'https://chatrig.c0nn3ct.info',
    );
    expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/c0nn3ct-info/chatrig',
    );
  });

  // The pane draws the index's hollow lamp at capture size and repeats the
  // index's status line, so the two places agree; the caption that apologised
  // for the missing screenshots is gone (owner-directed 2026-10-05).
  it('shows the hollow lamp and the index status instead of a capture', () => {
    const { container } = render(<Harness start="next" />);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByText('Work in progress')).toBeNull();
    expect(screen.queryByText(/We will add screenshots/)).toBeNull();
    expect(screen.getByText('listed when it is ready to ship')).toBeInTheDocument();
    expect(container.querySelector('.next-lamp')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('link', { name: /Suggest something/ })).toHaveAttribute(
      'href',
      'mailto:hello@c0nn3ct.info?subject=An%20idea%20for%20the%20workshop',
    );
    expect(screen.getByRole('link', { name: /See the promises/ })).toHaveAttribute(
      'href',
      '#settled',
    );
  });

  // The row of three fact cards under each product is gone (owner-directed):
  // the details card says what the product is, its own site says the rest.
  it('carries no fact cards under the product', () => {
    const { container } = render(<Harness />);
    expect(container.querySelector('.fact-card')).toBeNull();
    // The ordinal lives on the rail alone now.
    expect(screen.getAllByText('01')).toHaveLength(1);
  });
});

describe('Work lightbox', () => {
  it('opens the capture full size and closes again', async () => {
    render(<Harness />);
    await userEvent.click(
      screen.getAllByRole('button', { name: /Open the screenshot full size/ })[0],
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    // The capture closes too, so the hint no longer says "outside the image",
    // and it keeps the width it needs instead of the half the centring left it.
    const hint = screen.getByText('Select anywhere to close');
    expect(hint).toHaveClass('w-max', 'max-w-[calc(100vw-32px)]', 'text-center');
    // The page under the dialog holds still: a swipe on a phone scrolled it.
    expect(document.documentElement.style.overflow).toBe('hidden');
    const close = screen.getByRole('button', { name: 'Close the preview' });
    expect(close).toHaveFocus();
    await userEvent.click(close);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('closes on Escape', async () => {
    render(<Harness />);
    await userEvent.click(
      screen.getAllByRole('button', { name: /Open the screenshot full size/ })[0],
    );
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays open for any other key', async () => {
    render(<Harness />);
    await userEvent.click(
      screen.getAllByRole('button', { name: /Open the screenshot full size/ })[0],
    );
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows the capture it was opened from, and names itself after it once', async () => {
    render(<Harness start="aria2t" />);
    await userEvent.click(
      screen.getAllByRole('button', { name: /Open the screenshot full size/ })[0],
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('img')).toHaveAttribute('src', '/media/aria2t-promo-light.webp');
    expect(dialog).toHaveAccessibleName('Aria2t · Overview');
    // The description is the dialog's name, so the image itself stays out of
    // the tree rather than reading the same sentence a second time.
    expect(dialog.querySelector('img')).toHaveAttribute('alt', '');
  });

  // aria-modal hides the page behind from a screen reader but leaves the tab
  // ring alone, so without this Tab walked into content the reader could not
  // see. The ring is closed by hand: it is a modal, not a keyboard trap, and
  // Escape is still the way out.
  it('keeps Tab inside the dialog, wrapping at both ends', async () => {
    render(<Harness />);
    await userEvent.click(screen.getAllByRole('button', { name: /Open the screenshot/ })[0]);
    const dialog = screen.getByRole('dialog');
    const inside = () => dialog.contains(document.activeElement);

    // Forward from the last control lands back on the first.
    for (let i = 0; i < 8; i++) {
      await userEvent.tab();
      expect(inside()).toBe(true);
    }
    // And backwards from the first lands on the last.
    for (let i = 0; i < 8; i++) {
      await userEvent.tab({ shift: true });
      expect(inside()).toBe(true);
    }
  });

  it('hands the keyboard back to the thumbnail it was opened from', async () => {
    render(<Harness />);
    const opener = screen.getAllByRole('button', { name: /Open the screenshot full size/ })[0];
    await userEvent.click(opener);
    await userEvent.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });

  // Opening a capture is a zoom rather than a jump to somewhere else, so the
  // dialog is the same carousel the pane holds: the whole set, and the reader
  // can keep going through it without closing and reopening.
  it('carries the pane whole rather than the one capture', async () => {
    render(<Harness start="aria2t" />);
    await userEvent.click(screen.getAllByRole('button', { name: /Open the screenshot/ })[1]);
    const dialog = screen.getByRole('dialog');
    // Four captures, plus the copy of the first that closes the loop.
    expect(dialog.querySelectorAll('img')).toHaveLength(5);
    expect(dialog.querySelectorAll('.shot-slide[aria-hidden="true"]')).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: 'Next screen' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Previous screen' })).toBeInTheDocument();
  });

  // Clicking the capture opened it, so clicking it again closes it. The
  // chevrons sit on top of that surface and have to be exempt, or the carousel
  // could only ever be advanced once.
  it('collapses on a click anywhere but the carousel controls', async () => {
    render(<Harness />);
    await userEvent.click(screen.getAllByRole('button', { name: /Open the screenshot/ })[0]);
    const dialog = screen.getByRole('dialog');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Next screen' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Previous screen' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await userEvent.click(dialog.querySelector('.shot-slide') as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
