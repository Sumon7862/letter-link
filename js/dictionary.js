/**
 * English meanings + Bangla gloss + pronunciation audio URL, cached offline.
 */
(function () {
    const CACHE_KEY = 'letter-link-meanings-v4';
    const MAX_CACHE = 400;
    let cache = Object.create(null);

    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) cache = JSON.parse(raw) || Object.create(null);
    } catch (_) {
        cache = Object.create(null);
    }

    function persist() {
        try {
            const keys = Object.keys(cache);
            if (keys.length > MAX_CACHE) {
                keys.slice(0, keys.length - MAX_CACHE).forEach(k => { delete cache[k]; });
            }
            localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
        } catch (_) { /* quota / private mode */ }
    }

    function normalize(word) {
        return String(word || '').trim().toUpperCase();
    }

    function looksLikeBangla(text) {
        return /[\u0980-\u09FF]/.test(String(text || ''));
    }

    function cleanBn(text, sourceEn) {
        const out = String(text || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
        if (!out) return '';
        if (!looksLikeBangla(out)) return '';
        if (out.toLowerCase() === String(sourceEn || '').toLowerCase()) return '';
        return out;
    }

    async function translateGoogle(q) {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&q=${encodeURIComponent(q)}`;
        const res = await fetch(url);
        if (!res.ok) return '';
        const data = await res.json();
        const parts = Array.isArray(data && data[0]) ? data[0] : [];
        const joined = parts.map(row => (Array.isArray(row) ? row[0] : '')).join('').trim();
        return cleanBn(joined, q);
    }

    async function translateMyMemory(q) {
        const params = new URLSearchParams({
            q,
            langpair: 'en|bn',
            de: 'letterlink@local.app'
        });
        const res = await fetch(`https://api.mymemory.translated.net/get?${params}`);
        if (!res.ok) return '';
        const data = await res.json();
        const primary = cleanBn(data && data.responseData && data.responseData.translatedText, q);
        if (primary) return primary;
        const matches = Array.isArray(data && data.matches) ? data.matches : [];
        for (const match of matches) {
            const candidate = cleanBn(match && match.translation, q);
            if (candidate) return candidate;
        }
        return '';
    }

    async function translateLingva(q) {
        const res = await fetch(`https://lingva.ml/api/v1/en/bn/${encodeURIComponent(q)}`);
        if (!res.ok) return '';
        const data = await res.json();
        return cleanBn(data && data.translation, q);
    }

    async function translateWordToBn(word) {
        const q = String(word || '').trim().toLowerCase().slice(0, 80);
        if (!q) return '';
        const sources = [translateGoogle, translateMyMemory, translateLingva];
        for (const source of sources) {
            try {
                const out = await source(q);
                if (out) return out;
            } catch (_) { /* try next */ }
        }
        return '';
    }

    async function fetchEnglish(key) {
        const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key.toLowerCase())}`);
        if (!res.ok) {
            return {
                meanings: [],
                phonetic: '',
                audio: '',
                error: res.status === 404
                    ? 'No definition found for this word.'
                    : 'Could not load meaning right now.'
            };
        }
        const data = await res.json();
        const entry = Array.isArray(data) ? data[0] : null;
        const meanings = [];
        if (entry && Array.isArray(entry.meanings)) {
            entry.meanings.forEach(block => {
                const part = block.partOfSpeech || 'word';
                (block.definitions || []).slice(0, 2).forEach(def => {
                    if (def.definition) {
                        meanings.push({
                            part,
                            definition: def.definition,
                            example: def.example || ''
                        });
                    }
                });
            });
        }
        const phonetics = Array.isArray(entry && entry.phonetics) ? entry.phonetics : [];
        const phonetic = (entry && entry.phonetic) || (phonetics.find(p => p.text) || {}).text || '';
        const audio = (phonetics.find(p => p.audio) || {}).audio || '';
        return { meanings: meanings.slice(0, 4), phonetic, audio, error: '' };
    }

    let activeAudio = null;

    function stopSpeaking() {
        try {
            if (window.LetterLinkTTS && typeof window.LetterLinkTTS.stop === 'function') {
                window.LetterLinkTTS.stop();
            }
        } catch (_) { /* ignore */ }
        try {
            if (activeAudio) {
                activeAudio.pause();
                activeAudio.src = '';
                activeAudio = null;
            }
        } catch (_) { /* ignore */ }
        if (typeof speechSynthesis !== 'undefined') {
            try { speechSynthesis.cancel(); } catch (_) { /* ignore */ }
        }
    }

    function speakNative(text) {
        try {
            if (window.LetterLinkTTS && typeof window.LetterLinkTTS.speak === 'function') {
                return !!window.LetterLinkTTS.speak(String(text || ''));
            }
        } catch (_) { /* ignore */ }
        return false;
    }

    function playAudioUrl(url) {
        return new Promise((resolve, reject) => {
            try {
                if (activeAudio) {
                    try {
                        activeAudio.pause();
                        activeAudio.src = '';
                    } catch (_) { /* ignore */ }
                }
                const audio = new Audio();
                activeAudio = audio;
                audio.preload = 'auto';
                let settled = false;
                const fail = (err) => {
                    if (settled) return;
                    settled = true;
                    reject(err || new Error('audio failed'));
                };
                const ok = () => {
                    if (settled) return;
                    settled = true;
                    resolve(true);
                };
                audio.addEventListener('ended', () => { activeAudio = null; }, { once: true });
                audio.addEventListener('error', () => fail(new Error('load error')), { once: true });
                audio.addEventListener('playing', ok, { once: true });
                window.setTimeout(() => {
                    if (!settled) fail(new Error('timeout'));
                }, 2500);
                audio.src = url;
                const playPromise = audio.play();
                if (playPromise && typeof playPromise.then === 'function') {
                    playPromise.then(() => ok()).catch(fail);
                }
            } catch (err) {
                reject(err);
            }
        });
    }

    function speakWithSynth(text) {
        if (typeof speechSynthesis === 'undefined') return false;
        try {
            speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text.toLowerCase());
            utter.lang = 'en-US';
            utter.rate = 0.9;
            const voices = speechSynthesis.getVoices();
            const en = voices.find(v => /en(-|_)US/i.test(v.lang))
                || voices.find(v => /^en(-|_)/i.test(v.lang));
            if (en) utter.voice = en;
            speechSynthesis.speak(utter);
            return true;
        } catch (_) {
            return false;
        }
    }

    async function speak(word, audioUrl) {
        const text = String(word || '').trim();
        if (!text) return false;

        // Android native TTS — most reliable inside Capacitor WebView.
        if (speakNative(text)) return true;
        if (window.LetterLinkTTS) {
            await new Promise(resolve => window.setTimeout(resolve, 450));
            if (speakNative(text)) return true;
        }

        if (audioUrl) {
            try {
                await playAudioUrl(audioUrl);
                return true;
            } catch (_) { /* fall through */ }
        }

        return speakWithSynth(text);
    }

    async function lookup(word) {
        const key = normalize(word);
        if (!key) return { word: key, meanings: [], bangla: '', audio: '', error: 'Empty word' };

        const cached = cache[key];
        if (cached && Array.isArray(cached.meanings) && cached.meanings.length) {
            let bangla = cached.bangla || '';
            if (!bangla) {
                bangla = await translateWordToBn(key);
                if (bangla) {
                    cached.bangla = bangla;
                    persist();
                }
            }
            return {
                word: key,
                meanings: cached.meanings,
                phonetic: cached.phonetic || '',
                bangla,
                audio: cached.audio || '',
                cached: true
            };
        }

        try {
            const en = await fetchEnglish(key);
            if (en.error && !en.meanings.length) {
                const banglaOnly = await translateWordToBn(key);
                return { word: key, meanings: [], bangla: banglaOnly, audio: '', error: en.error };
            }

            const bangla = await translateWordToBn(key);
            const payload = {
                meanings: en.meanings,
                phonetic: en.phonetic || '',
                audio: en.audio || '',
                bangla: bangla || ''
            };
            // Only persist when we have English meanings; keep retrying empty Bangla next open.
            cache[key] = payload;
            persist();
            return {
                word: key,
                meanings: payload.meanings,
                phonetic: payload.phonetic,
                bangla: payload.bangla,
                audio: payload.audio,
                cached: false
            };
        } catch (_) {
            return {
                word: key,
                meanings: [],
                bangla: '',
                audio: '',
                error: 'Connect to the internet once to learn this word’s meaning.'
            };
        }
    }

    window.LetterLinkDictionary = { lookup, normalize, speak };
})();
