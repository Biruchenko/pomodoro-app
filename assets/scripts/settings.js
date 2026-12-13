/* === Settings module ===
 *
 * Data flow:
 *   1. User picks font/color/time in the settings dialog.
 *   2. Choices are held in a "pending" object (UI only, not yet applied).
 *   3. Clicking Apply writes pending values to:
 *      - <html> data-font / data-color (consumed by SCSS)
 *      - localStorage (persistence across reloads)
 *      - timer data-duration attributes (consumed by timer module)
 *   4. Close (X / backdrop / Escape) discards pending changes.
 *
 * Attribute naming convention:
 *   - HTML option buttons: data-font="sans", data-color="red"
 *   - <html> element:      data-font="sans", data-color="red"
 *   - localStorage keys:   pomodoro-font, pomodoro-color
 *   - CSS hooks:          [data-font="..."], [data-color="..."]
 *
 * Defaults match the .active buttons already present in index.html
 * and the :root defaults in assets/styles/styles.css.
 *  *
 * Focus trap (accessibility):
 *   - Tab / Shift+Tab cycle only inside the dialog while open.
 *   - Escape closes the dialog via the same flow as the X button.
 *   - Focus moves to the first focusable element on open.
 *   - Focus returns to the settings trigger button on close.
 *
 * Validation:
 *   - Saved localStorage values are checked against allowed lists
 *     (font: sans/serif/mono, color: red/cyan/purple).
 *   - Invalid or missing values fall back to defaults and are
 *     re-saved to localStorage so storage self-heals.
 */

export const initSettings = function () {
	const settingsBtn = document.getElementById('settings-btn');
	const settingsPopup = document.getElementById('settings-popup');
	const settingsCloseBtn = document.getElementById('settings-close-btn');
	const settingsTimeInput = document.querySelectorAll('.item-settings__number-input');
	const settingsIncreaseTimeBtns = document.querySelectorAll('.item-settings__number-input-btn[aria-label="Increase time"]');
	const settingsDecreaseTimeBtns = document.querySelectorAll('.item-settings__number-input-btn[aria-label="Decrease time"]');
	const htmlEl = document.documentElement;
	const settingsForm = document.querySelector('.settings__form');
	let isClosing = false;
	let previouslyFocusedElement = null;
	const ALLOWED_FONTS = ['sans', 'serif', 'mono'];
	const ALLOWED_COLORS = ['red', 'cyan', 'purple'];

	/* === Pending settings state ===
	 * Values the user has picked but not yet applied.
	 * Kept separate so Cancel/close discards them.
	 */
	let pending = {
		font: 'sans',
		color: 'red',
		pomodoro: 25,
		shortBreak: 5,
		longBreak: 15,
	};

	/* === Focus trap for settings dialog === */
	const getFocusableElements = function () {
		const focusableSelectors = ['button:not([disabled])', '[href]', 'input:not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])'].join(', ');
		return Array.from(settingsPopup.querySelectorAll(focusableSelectors));
	};

	const handleKeydown = e => {
		// Escape closes the dialog
		if (e.key === 'Escape' && settingsPopup.open) {
			closePopup();
			return;
		}

		// Trap Tab inside the dialog
		if (e.key !== 'Tab') return;

		const focusableElements = getFocusableElements();
		if (focusableElements.length === 0) return;

		const firstElement = focusableElements[0];
		const lastElement = focusableElements[focusableElements.length - 1];

		if (e.shiftKey && document.activeElement === firstElement) {
			e.preventDefault();
			lastElement.focus();
		} else if (!e.shiftKey && document.activeElement === lastElement) {
			e.preventDefault();
			firstElement.focus();
		}
	};

	/* === Toggle the settings dialog (open/close) === */
	const openPopup = function () {
		previouslyFocusedElement = document.activeElement;

		isClosing = false;
		settingsPopup.classList.remove('closing');
		settingsPopup.showModal();
		document.body.classList.add('no-scroll');

		// Trap focus and move focus into the dialog
		document.addEventListener('keydown', handleKeydown);

		const focusableElements = getFocusableElements();
		if (focusableElements.length > 0) {
			focusableElements[0].focus();
		}
	};

	const closePopup = function () {
		if (isClosing) return;
		isClosing = true;

		// Stop trapping focus
		document.removeEventListener('keydown', handleKeydown);

		settingsPopup.classList.add('closing');

		settingsPopup.close();
		settingsPopup.classList.remove('closing');
		isClosing = false;
		document.body.classList.remove('no-scroll');

		if (previouslyFocusedElement) {
			previouslyFocusedElement.focus();
		}

		/*
		settingsPopup.addEventListener(
			'transitionend',
			e => {
				if (e.propertyName !== 'opacity' || !isClosing) return;

				settingsPopup.close();
				settingsPopup.classList.remove('closing');
				isClosing = false;
				document.body.classList.remove('no-scroll');

				// Return focus to the button that opened the dialog
				if (previouslyFocusedElement) {
					previouslyFocusedElement.focus();
				}
			},
			{ once: true }
		);
		*/
	};

	settingsBtn.addEventListener('click', openPopup);
	settingsCloseBtn.addEventListener('click', closePopup);

	settingsPopup.addEventListener('click', e => {
		if (e.target === settingsPopup) closePopup();
	});

	/* === Increase / decrease timer inputs via step buttons === */
	const stepInput = function (btn, direction) {
		const input = document.getElementById(btn.getAttribute('aria-controls'));
		if (!input.value) input.value = input.placeholder || 0;
		if (direction === 'up') input.stepUp();
		else input.stepDown();
	};

	settingsIncreaseTimeBtns.forEach(btn => {
		btn.addEventListener('click', () => stepInput(btn, 'up'));
	});

	settingsDecreaseTimeBtns.forEach(btn => {
		btn.addEventListener('click', () => stepInput(btn, 'down'));
	});

	/* === Select and set font and color === */

	// 1. Highlight the active button in settings
	const updateActiveButtons = function (type, activeValue) {
		document.querySelectorAll(`[data-${type}]`).forEach(btn => {
			const isMatch = btn.getAttribute(`data-${type}`) === activeValue;
			btn.classList.toggle('active', isMatch);
		});
	};

	// 2. Time inputs — update pending only (applied on Apply)
	settingsTimeInput.forEach(input => {
		input.addEventListener('input', () => {
			const val = Number(input.value);
			if (!Number.isNaN(val)) {
				if (input.id === 'pomodoro-time-input') pending.pomodoro = val;
				if (input.id === 'short-break-time-input') pending.shortBreak = val;
				if (input.id === 'long-break-time-input') pending.longBreak = val;
			}
		});

		input.addEventListener('keydown', e => {
			if (e.key === 'Enter') {
				e.preventDefault();
				e.target.blur();
			}
		});
	});

	// 3. Font buttons — update pending only
	document.querySelectorAll('[data-font]').forEach(btn => {
		btn.addEventListener('click', () => {
			pending.font = btn.dataset.font;
			updateActiveButtons('font', pending.font);
		});
	});

	// 4. Color buttons — update pending only
	document.querySelectorAll('[data-color]').forEach(btn => {
		btn.addEventListener('click', () => {
			pending.color = btn.dataset.color;
			updateActiveButtons('color', pending.color);
		});
	});

	/* === Read applied values (localStorage or defaults) into pending === */
	const syncPendingFromApplied = function () {
		const savedFont = getSavedValue('pomodoro-font', 'sans', ALLOWED_FONTS);
		const savedColor = getSavedValue('pomodoro-color', 'red', ALLOWED_COLORS);

		pending.font = savedFont;
		pending.color = savedColor;

		const pomodoroInput = document.getElementById('pomodoro-time-input');
		const shortInput = document.getElementById('short-break-time-input');
		const longInput = document.getElementById('long-break-time-input');

		pending.pomodoro = Number(pomodoroInput.value || pomodoroInput.placeholder) || 25;
		pending.shortBreak = Number(shortInput.value || shortInput.placeholder) || 5;
		pending.longBreak = Number(longInput.value || longInput.placeholder) || 15;
	};

	/* === Validate a saved localStorage value against allowed options === */
	const getSavedValue = (key, defaultValue, allowed) => {
		let saved;

		try {
			saved = localStorage.getItem(key);
		} catch (e) {
			// localStorage disabled or quota exceeded
			return defaultValue;
		}

		if (saved && allowed.includes(saved)) {
			return saved;
		}

		// Value is missing, invalid, or no longer exists (renamed theme, etc.)
		// Self-heal: save the default back so next load is clean
		try {
			localStorage.setItem(key, defaultValue);
		} catch (e) {
			// ignore write errors too
		}

		return defaultValue;
	};

	/* === Apply all pending settings to the page === */
	const applyAllSettings = function () {
		// 1. Font & color on <html> (SCSS reads these)
		htmlEl.setAttribute('data-font', pending.font);
		htmlEl.setAttribute('data-color', pending.color);

		// 2. Persist
		localStorage.setItem('pomodoro-font', pending.font);
		localStorage.setItem('pomodoro-color', pending.color);

		// 3. Timer durations — write to data-duration on timer displays
		const pomodoroDisplay = document.getElementById('pomodoro-timer');
		const shortDisplay = document.getElementById('short-timer');
		const longDisplay = document.getElementById('long-timer');

		pomodoroDisplay.dataset.duration = pending.pomodoro + ':00';
		pomodoroDisplay.textContent = `${String(pending.pomodoro).padStart(2, '0')}:00`;

		shortDisplay.dataset.duration = pending.shortBreak + ':00';
		shortDisplay.textContent = `${String(pending.shortBreak).padStart(2, '0')}:00`;

		longDisplay.dataset.duration = pending.longBreak + ':00';
		longDisplay.textContent = `${String(pending.longBreak).padStart(2, '0')}:00`;

		// 4. Highlight active font/color buttons to match applied state
		updateActiveButtons('font', pending.font);
		updateActiveButtons('color', pending.color);

		//Notify timer that durations changed
		window.dispatchEvent(new CustomEvent('settings-applied'));
	};

	// 5. Apply button — write pending to page, save, close
	settingsForm.addEventListener('submit', e => {
		e.preventDefault();
		applyAllSettings();
		closePopup();
	});

	// Run on startup
	syncPendingFromApplied();
	applyAllSettings();
};
