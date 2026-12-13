/* === Timer module ===
 *
 * Purpose:
 *   Controls the three Pomodoro modes (pomodoro, short break, long break)
 *   as a tab widget. Clicking a mode tab switches the visible timer display,
 *   starts/pauses/restarts the countdown, and animates the circular
 *   progress ring.
 *
 * Data flow:
 *   1. Mode buttons (.timer__mode) act as tabs with role="tab".
 *   2. Timer displays (.count-timer__display) act as tab panels with
 *      role="tabpanel", linked via aria-controls / aria-labelledby.
 *   3. Clicking a mode tab hides all panels, shows the matching panel,
 *      and resets the progress ring to full unless the mode was previously
 *      paused (then it restores the saved position).
 *   4. Start reads data-duration from the active display, counts down every
 *      second, drains the progress ring from 100% to 0%, and shows the
 *      restart button when time reaches 00:00.
 *   5. Pause freezes the countdown and saves elapsed time per mode so
 *      switching modes and returning resumes from the same position.
 *   6. Restart resets the active display to its data-duration value and
 *      restores the full progress ring.
 *
 * State:
 *   - currentTimer      : reference to the active .count-timer__display
 *   - timerInterval     : active setInterval ID (null when stopped)
 *   - startTimestamp    : Date.now() offset used for resume math
 *   - timerState (Map)  : stores elapsed milliseconds per display so each
 *                         mode remembers its own paused position
 *   - rafId             : requestAnimationFrame ID for the smooth ring loop
 *   - currentOffset     : current visual stroke-dashoffset value
 *   - targetOffset      : target stroke-dashoffset the ring animates toward
 *
 * Progress bar:
 *   - SVG circle with stroke-dasharray set to its real circumference
 *   - stroke-dashoffset animates from full circumference (100%) to 0 (empty)
 *   - Ring is full on idle/start/restart, drains while counting down
 *   - Pause freezes the ring at its current position
 * 	 - Ring drains smoothly via requestAnimationFrame interpolation rather
 *     than jumping once per second
 *
 * Settings integration:
 *   - Listens for window 'settings-applied' event dispatched by settings.js
 *   - On settings change: clears interval, wipes timerState, resets ring to
 *     full, updates active display textContent to the new data-duration
 *
 * Accessibility:
 *   - role="tablist" on .timer__modes, role="tab" on mode buttons
 *   - aria-selected indicates the active mode tab
 *   - aria-controls on buttons, aria-labelledby on panels
 *   - role="progressbar" with aria-valuenow updated as percent changes
 *
 * Edge cases handled:
 *  - Switching modes while a timer is running stops that timer first
 *  - Changing duration in settings wipes paused state for all modes
 * 	- Animation loop is cancelled on pause, restart, mode switch,
 *    completion, and settings change
 */
export const initTimer = function () {
	const pomodoroModes = document.querySelectorAll('.timer__mode');
	const timerDisplays = document.querySelectorAll('.count-timer__display');
	const startTimerBtn = document.getElementById('start-btn');
	const pauseTimerBtn = document.getElementById('pause-btn');
	const restartTimerBtn = document.getElementById('restart-btn');
	const progressBar = document.querySelector('.timer__progress-bar');
	const progressBarRingFill = document.querySelector('.timer__progress-ring-fill');
	let currentTimer = null;
	let timerInterval = null;
	let startTimestamp = null;
	const timerState = new Map();
	let rafId = null;
	let currentOffset = 0;
	let targetOffset = 0;
	let alarmAudio = null;
	const status = document.getElementById('timer-status');

	const hideAllActiveModes = function () {
		pomodoroModes.forEach(mode => {
			mode.classList.remove('active');
			mode.setAttribute('aria-selected', 'false');
		});
	};

	const hideAllTimerPanels = function () {
		timerDisplays.forEach(display => {
			display.classList.remove('active');
			display.setAttribute('aria-hidden', 'true');
			display.setAttribute('aria-live', 'off');
		});
	};

	if (progressBarRingFill) {
		const length = progressBarRingFill.getTotalLength();
		progressBarRingFill.style.strokeDasharray = length;
		progressBarRingFill.style.strokeDashoffset = 0;
	}

	const animateRing = function () {
		if (!progressBarRingFill) return;

		//Smoothly interpolate current visual offset toward target
		currentOffset += (targetOffset - currentOffset) * 0.15;

		//Snap when close enough to avoid endless micro-frames
		if (Math.abs(targetOffset - currentOffset) < 0.5) {
			currentOffset = targetOffset;
			rafId = null;
		} else {
			rafId = requestAnimationFrame(animateRing);
		}

		progressBarRingFill.style.strokeDashoffset = currentOffset;
	};

	const setTimerProgress = function (percent) {
		if (!progressBarRingFill) return;
		const length = progressBarRingFill.getTotalLength();
		// const offset = length * (1 - percent / 100);
		// progressBarRingFill.style.strokeDashoffset = Math.max(0, Math.min(length, offset));
		targetOffset = length * (1 - percent / 100);
		targetOffset = Math.max(0, Math.min(length, targetOffset));
		progressBar?.setAttribute('aria-valuenow', Math.round(percent));

		if (!rafId) {
			rafId = requestAnimationFrame(animateRing);
		}
	};

	const resetTimerProgress = function () {
		setTimerProgress(100);
	};

	const setControls = function (start, pause, restart) {
		startTimerBtn.classList.toggle('active', start);
		pauseTimerBtn.classList.toggle('active', pause);
		restartTimerBtn.classList.toggle('active', restart);

		// startTimerBtn.setAttribute('aria-pressed', start);
		// pauseTimerBtn.setAttribute('aria-pressed', pause);
		// restartTimerBtn.setAttribute('aria-pressed', restart);
	};

	const formatTime = function (minutes, seconds) {
		return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
	};

	const getElapsed = function (display) {
		return timerState.get(display)?.timeElapsed || 0;
	};

	const setElapsed = function (display, ms) {
		timerState.set(display, { timeElapsed: ms });
	};

	const handleBeforeUnload = function (e) {
		if (timerInterval) {
			e.preventDefault();
			e.returnValue = '';
		}
	};

	const playAlarm = function () {
		// if (document.visibilityState === 'hidden') return;

		// try {
		// 	if (!alarmAudio) {
		// 		alarmAudio = new Audio('./assets/audio/alarm.mp3');
		// 	}
		// 	alarmAudio.currentTime = 0;
		// 	alarmAudio.play().catch(e => {
		// 		console.warn('Alarm playback blocked:', e);
		// 	});
		// } catch (e) {
		// 	console.warn('Audio not supported:', e);
		// }
		try {
			alarmAudio.currentTime = 0;
			alarmAudio.play().catch(e => {
				console.warn('Alarm playback blocked:', e);
			});
		} catch (e) {
			console.warn('Audio not supported:', e);
		}
	};

	const stopAlarm = function () {
		if (alarmAudio) {
			alarmAudio.pause();
			alarmAudio.currentTime = 0;
		}
	};

	const startTimer = function (timerDisplay) {
		if (timerInterval) {
			clearInterval(timerInterval);
		}

		const timerDuration = timerDisplay.getAttribute('data-duration').split(':');
		const minutes = Number(timerDuration[0]) || 0;
		const seconds = Number(timerDuration[1]) || 0;
		const timerDurationInMs = (minutes * 60 + seconds) * 1000;

		let timeElapsed = getElapsed(timerDisplay);

		//Fresh start: reset elapsed. Resume: keep elapsed and backdate timestamp
		if (!(timerInterval === null && timeElapsed > 0)) {
			timeElapsed = 0;
		}

		startTimestamp = Date.now() - timeElapsed;

		setControls(false, true, false);
		status.textContent = 'Pomodoro started';

		const percent = ((timerDurationInMs - timeElapsed) / timerDurationInMs) * 100;
		setTimerProgress(Math.max(0, Math.min(100, percent)));

		window.addEventListener('beforeunload', handleBeforeUnload);

		timerInterval = setInterval(function () {
			timeElapsed = Date.now() - startTimestamp;
			const timeRemaining = timerDurationInMs - timeElapsed;

			if (timeRemaining <= 0) {
				clearInterval(timerInterval);
				cancelAnimationFrame(rafId);
				rafId = null;
				window.removeEventListener('beforeunload', handleBeforeUnload);
				timerInterval = null;
				timeElapsed = 0;
				setElapsed(timerDisplay, 0);
				timerDisplay.textContent = '00:00';
				setTimerProgress(100);
				setControls(false, false, true);
				playAlarm();
				status.textContent = 'Time is up';
			} else {
				const totalSeconds = Math.ceil(timeRemaining / 1000);
				const minutes = Math.floor(totalSeconds / 60);
				const seconds = totalSeconds % 60;
				timerDisplay.textContent = formatTime(minutes, seconds);

				//Update progress bar ring: percent of time remaining
				// const percent = (timeRemaining / timerDurationInMs) * 100;
				const percent = ((timerDurationInMs - timeElapsed) / timerDurationInMs) * 100;
				// setTimerProgress(percent);
				setTimerProgress(Math.max(0, Math.min(100, percent)));
				setElapsed(timerDisplay, timeElapsed);
			}
		}, 1000);
	};

	const pauseTimer = function () {
		if (timerInterval && currentTimer) {
			const timeElapsed = Date.now() - startTimestamp;
			setElapsed(currentTimer, timeElapsed);
			clearInterval(timerInterval);
			cancelAnimationFrame(rafId);
			stopAlarm();
			rafId = null;
			timerInterval = null;
			window.removeEventListener('beforeunload', handleBeforeUnload);
		}
		setControls(true, false, false);
		status.textContent = 'Paused at ' + currentTimer.textContent;
	};

	const restartTimer = function () {
		if (currentTimer) {
			if (timerInterval) {
				clearInterval(timerInterval);
				cancelAnimationFrame(rafId);
				stopAlarm();
				rafId = null;
				timerInterval = null;
				window.removeEventListener('beforeunload', handleBeforeUnload);
			}

			setElapsed(currentTimer, 0);

			const duration = currentTimer.getAttribute('data-duration');
			const parts = duration.split(':');
			const minutes = Number(parts[0]) || 0;
			const seconds = Number(parts[1]) || 0;
			currentTimer.textContent = formatTime(minutes, seconds);
			setTimerProgress(100);
			setControls(true, false, false);
		}
	};

	pomodoroModes.forEach(mode => {
		mode.addEventListener('click', () => {
			//Save the currently running mode's elapsed time before switching
			if (timerInterval && currentTimer) {
				const timeElapsed = Date.now() - startTimestamp;
				setElapsed(currentTimer, timeElapsed);
				clearInterval(timerInterval);
				cancelAnimationFrame(rafId);
				stopAlarm();
				rafId = null;
				timerInterval = null;
			}

			// Deactivate all tabs
			hideAllActiveModes();

			// Activate clicked tab
			mode.classList.add('active');
			mode.setAttribute('aria-selected', 'true');

			// Hide all timer panels
			hideAllTimerPanels();

			// Show the matching panel using aria-controls
			const targetId = mode.getAttribute('aria-controls');
			const targetDisplay = document.getElementById(targetId);

			if (targetDisplay) {
				targetDisplay.classList.add('active');
				targetDisplay.setAttribute('aria-hidden', 'false');
				// targetDisplay.setAttribute('aria-live', 'polite');
			}

			// Track active timer for start/pause/stop
			currentTimer = targetDisplay;

			//Restore progress ring: full circle if never started or finished, otherwise where it was paused
			const savedElapsed = getElapsed(targetDisplay);
			if (savedElapsed === 0) {
				resetTimerProgress();
			} else {
				const durationStr = targetDisplay.getAttribute('data-duration').split(':');
				const durMinutes = Number(durationStr[0]) || 0;
				const durSeconds = Number(durationStr[1]) || 0;
				const durMs = (durMinutes * 60 + durSeconds) * 1000;
				if (durMs > 0) {
					const percent = ((durMs - savedElapsed) / durMs) * 100;
					setTimerProgress(percent);
				}
			}
			setControls(true, false, false);
		});
	});

	startTimerBtn.addEventListener('click', () => {
		alarmAudio ??= new Audio('./assets/audio/alarm.mp3');
		alarmAudio.load();
		if (currentTimer) {
			startTimer(currentTimer);
		}
	});

	pauseTimerBtn.addEventListener('click', pauseTimer);

	restartTimerBtn.addEventListener('click', restartTimer);

	// Initial state
	setControls(true, false, false);
	resetTimerProgress();

	// Initialize currentTimer to the already-active mode (pomodoro by default)
	const initialActive = document.querySelector('.timer__mode[aria-selected="true"]');
	if (initialActive) {
		currentTimer = document.getElementById(initialActive.getAttribute('aria-controls'));
	}

	//Reset timer when settings are applied (new duration)
	window.addEventListener('settings-applied', () => {
		if (timerInterval) {
			clearInterval(timerInterval);
			cancelAnimationFrame(rafId);
			stopAlarm();
			rafId = null;
			timerInterval = null;
		}

		timerState.clear();
		startTimestamp = null;

		if (currentTimer) {
			const duration = currentTimer.getAttribute('data-duration');
			currentTimer.textContent = duration;
			setTimerProgress(100);
		}

		setControls(true, false, false);
	});
};
