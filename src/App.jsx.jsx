// AI-News-Reader (React single-file sample)
// ---------------------------------------------------------
// Files you should create in a new React app (this file is App.jsx):
// - package.json (see notes below)
// - .env.local -> REACT_APP_NEWSAPI_KEY=your_key_here
// - src/App.jsx (this file)
// - src/index.js (standard CRA entry)
// ---------------------------------------------------------

/*
How it works (high level):
- Uses NewsAPI (or GNews) to fetch articles by category, date range, keywords.
- Uses the Web Speech API for voice recognition (user speaks a query like "sports today morning")
- Uses SpeechSynthesis (browser TTS) to read articles aloud in supported voices/languages.
- Uses LibreTranslate (optional) to translate article text into the requested language.
- Polls for updates at a configurable interval to provide day-to-day news refresh.

Notes & prerequisites:
- You need a News API key (e.g., from https://newsapi.org/) and put it in .env.local as REACT_APP_NEWSAPI_KEY.
- LibreTranslate public instance can be used for dev/testing at https://libretranslate.com/ but for production self-hosting is recommended.
- Voice features work best in Chromium-based browsers. SpeechRecognition availability is limited on some browsers.

Limitations:
- This is a single-file, educational sample — in production split code into components/services and handle rate limits/auth securely on a backend.


--- App.jsx ---
import React, { useEffect, useState, useRef } from 'react';

const NEWSAPI_KEY = process.env.REACT_APP_NEWSAPI_KEY || '';
const NEWSAPI_BASE = 'https://newsapi.org/v2';
const LIBRETRANSLATE_BASE = 'https://libretranslate.com/translate'; // optional

const CATEGORIES = ['general','business','entertainment','health','science','sports','technology'];

export default function App() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('general');
  const [language, setLanguage] = useState('en'); // target language for reading/translation
  const [articles, setArticles] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState('idle');
  const recognitionRef = useRef(null);
  const [pollInterval, setPollInterval] = useState(5); // minutes

  useEffect(() => {
    // Initialize Web Speech API (SpeechRecognition)
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const text = e.results[0][0].transcript;
        setQuery(text);
        setStatus('voice input received: ' + text);
        // parse spoken command (very simple parser)
        parseVoiceCommand(text);
      };
      rec.onend = () => {
        setListening(false);
      };
      rec.onerror = (err) => {
        console.error('Speech recognition error', err);
        setStatus('speech recognition error');
        setListening(false);
      };
      recognitionRef.current = rec;
    } else {
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => {
    // auto-fetch on category change or date change
    fetchNews();
  }, [category, fromDate, toDate]);

  useEffect(() => {
    // Polling for day-to-day updates
    const ms = pollInterval * 60 * 1000;
    const id = setInterval(() => fetchNews(), ms);
    return () => clearInterval(id);
  }, [pollInterval, category, fromDate, toDate]);

  async function fetchNews() {
    if (!NEWSAPI_KEY) {
      setStatus('No News API key set. Put REACT_APP_NEWSAPI_KEY in .env.local');
      return;
    }

    setStatus('fetching...');
    // Use everything or top-headlines depending on presence of query
    const params = new URLSearchParams();
    if (query) params.append('q', query);
    if (category) params.append('category', category);
    params.append('language', 'en'); // fetch in English (you can fetch other languages too)
    if (fromDate) params.append('from', fromDate);
    if (toDate) params.append('to', toDate);
    params.append('pageSize', 20);

    const url = ${NEWSAPI_BASE}/top-headlines?${params.toString()};

    try {
      const res = await fetch(url, {
        headers: { 'X-Api-Key': NEWSAPI_KEY }
      });
      const data = await res.json();
      if (data && data.articles) {
        setArticles(data.articles);
        setStatus('fetched ' + data.articles.length + ' articles');
      } else {
        setArticles([]);
        setStatus('no articles');
        console.warn(data);
      }
    } catch (err) {
      console.error(err);
      setStatus('fetch error');
    }
  }

  function startListening() {
    if (!recognitionRef.current) {
      setStatus('SpeechRecognition not supported in this browser');
      return;
    }
    try {
      recognitionRef.current.lang = language || 'en-US';
      recognitionRef.current.start();
      setListening(true);
      setStatus('listening...');
    } catch (err) {
      console.error(err);
      setStatus('listening error');
    }
  }

  function stopListening() {
    recognitionRef.current && recognitionRef.current.stop();
    setListening(false);
  }

  function parseVoiceCommand(text) {
    // Very simple parsing: look for category words and "today" or dates
    const lower = text.toLowerCase();
    for (const cat of CATEGORIES) {
      if (lower.includes(cat)) {
        setCategory(cat);
        break;
      }
    }
    if (lower.includes('today')) {
      const today = new Date().toISOString().slice(0,10);
      setFromDate(today);
      setToDate(today);
    }
    // check if user asked to read or listen
    if (lower.includes('read') || lower.includes('listen')) {
      // after fetch finishes, we'll auto-play first article
      setStatus('will read results when available');
    }
  }

  async function translateText(text, targetLang) {
    if (!targetLang || targetLang === 'en') return text;
    try {
      const res = await fetch(LIBRETRANSLATE_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: text, source: 'auto', target: targetLang, format: 'text' })
      });
      const j = await res.json();
      return j.translatedText || text;
    } catch (err) {
      console.warn('translate failed', err);
      return text; // fallback
    }
  }

  function speakText(text, lang = 'en-US') {
    if (!window.speechSynthesis) {
      setStatus('SpeechSynthesis (TTS) not supported');
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 1;
    utter.onend = () => setStatus('done speaking');
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setStatus('speaking...');
  }

  async function readArticle(article) {
    setStatus('preparing article');
    const full = (article.content || article.description || article.title || '');
    const translated = await translateText(full, language);
    // Determine lang code for speechSynthesis from language state
    const synthLang = language === 'en' ? 'en-US' : language;
    speakText(translated, synthLang);
  }

  return (
    <div className="min-h-screen p-6 font-sans">
      <header>
        <h1 style={{fontSize:24}}>AI News Reader (React sample)</h1>
        <p>Say a command like: "sports today" or "politics yesterday morning" then press mic.</p>
      </header>

      <section style={{marginTop:16}}>
        <div>
          <label>Category: </label>
          <select value={category} onChange={e=>setCategory(e.target.value)}>
            {CATEGORIES.map(c=> <option key={c} value={c}>{c}</option>)}
          </select>

          <label style={{marginLeft:12}}>Language (read as): </label>
          <select value={language} onChange={e=>setLanguage(e.target.value)}>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
            <option value="ar">Arabic</option>
            {/* add more codes as required */}
          </select>

          <label style={{marginLeft:12}}>From: </label>
          <input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)} />
          <label style={{marginLeft:8}}>To: </label>
          <input type="date" value={toDate} onChange={e=>setToDate(e.target.value)} />

          <div style={{marginTop:8}}>
            <input value={query} placeholder="search keywords (optional)" onChange={e=>setQuery(e.target.value)} />
            <button onClick={fetchNews} style={{marginLeft:8}}>Search</button>

            <button onClick={()=>{ listening? stopListening(): startListening(); }} style={{marginLeft:8}}>
              {listening? 'Stop Mic':'Start Mic'}
            </button>

            <label style={{marginLeft:12}}>Poll (mins): </label>
            <input type="number" value={pollInterval} onChange={e=>setPollInterval(Number(e.target.value))} style={{width:60}} />
          </div>
        </div>
      </section>

      <section style={{marginTop:20}}>
        <div>Status: {status}</div>
        <div style={{marginTop:12}}>
          {articles.length === 0 && <div>No articles yet. Click Search or change category.</div>}
          {articles.map((a, idx) => (
            <article key={idx} style={{border:'1px solid #ddd', padding:12, marginTop:8}}>
              <h3>{a.title}</h3>
              <p><small>{a.source?.name} — {new Date(a.publishedAt).toLocaleString()}</small></p>
              <p>{a.description}</p>
              <div>
                <button onClick={() => window.open(a.url, '_blank')}>Open</button>
                <button onClick={() => readArticle(a)} style={{marginLeft:8}}>Read aloud</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer style={{marginTop:24}}>
        <small>Sample app: For production run server-side proxy to hide API keys, handle rate-limits, and implement auth.</small>
      </footer>
    </div>
  );
}


/*
--- package.json (snippets) ---
{
  "name": "ai-news-reader",
  "version": "0.1.0",
  "private": true,
  "dependencies": {
    "react": "^18.x",
    "react-dom": "^18.x",
    "react-scripts": "^5.x"
  },
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build"
  }
}

Commands:
- npx create-react-app ai-news-reader
- Replace src/App.js with this App.jsx content and adjust imports
- Create .env.local with REACT_APP_NEWSAPI_KEY=YOUR_KEY
- npm start

Security & production notes:
- Don't commit API keys. For production, call News APIs from a backend to protect keys and to cache results.
- Respect rate limits and terms of service for any news/translation APIs.
- For better multilingual TTS, consider cloud TTS (Google, AWS Polly, Azure) and build server-side translation for privacy/quality.
*/