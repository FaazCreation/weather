document.addEventListener('DOMContentLoaded', () => {

  /* =====================
     UTILITIES
  ==================== */
  const $ = id => document.getElementById(id);
  const store = {
    get: k => JSON.parse(localStorage.getItem(k)),
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
  };

  function showError(msg) {
    $('error').textContent = msg;
    setTimeout(() => $('error').textContent = '', 5000);
  }

  function formatTime(date) {
    if (!date) return '—';
    return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  /* =====================
     STATE
  ==================== */
  let unit = store.get('unit') || 'C';
  let autoTimer = null;

  /* =====================
     WEATHER CODE MAP
  ==================== */
  function weatherName(code) {
    const map = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 61: 'Rain', 71: 'Snow', 80: 'Showers' };
    return map[code] || 'Unknown';
  }

  function weatherIcon(code) {
    const map = { 0: '01d', 1: '02d', 2: '03d', 3: '04d', 45: '50d', 48: '50d', 51: '09d', 61: '10d', 71: '13d', 80: '09d' };
    return `https://openweathermap.org/img/wn/${map[code] || '01d'}@2x.png`;
  }

  /* =====================
     DEFAULT CITY SETTINGS
  ==================== */
  const defaultCity = 'Dhaka, Bangladesh';
  const defaultLat = 23.8103;
  const defaultLon = 90.4125;

  /* =====================
     RECENT SEARCHES
  ==================== */
  let recent = store.get('recent') || [defaultCity];
  store.set('recent', recent);

  function saveRecent(city) {
    recent = recent.filter(c => c !== city && c !== defaultCity);
    recent = [defaultCity, city, ...recent].slice(0, 6); // Keep Dhaka at top
    store.set('recent', recent);
    renderRecent();
  }

  function renderRecent() {
    const wrap = $('recentList');
    if (!wrap) return;
    wrap.innerHTML = '';
    recent.forEach(c => {
      const b = document.createElement('button');
      b.textContent = c;
      b.onclick = () => fetchByCity(c);

      if (c === defaultCity) b.classList.add('pinned'); // Highlight Dhaka

      wrap.appendChild(b);
    });
  }

  /* =====================
     RENDER FUNCTIONS
  ==================== */
  function renderCurrent(city, cur) {
    $('city').textContent = city;
    $('temp').textContent = cur.temp != null ? Math.round(cur.temp) + '°' + unit : '—';
    $('desc').textContent = cur.desc || '—';
    $('humidity').textContent = cur.humidity != null ? cur.humidity + '%' : '—';
    $('wind').textContent = cur.wind != null ? cur.wind + ' km/h' : '—';
    $('feels').textContent = cur.feels != null ? Math.round(cur.feels) + '°' : '—';
    $('pressure').textContent = cur.pressure != null ? cur.pressure + ' hPa' : '—';
    $('visibility').textContent = cur.visibility != null ? cur.visibility + ' km' : '—';
    $('sunrise').textContent = formatTime(cur.sunrise);
    $('sunset').textContent = formatTime(cur.sunset);
    $('icon').src = cur.icon || '';
  }

  function renderDaily(days) {
    const wrap = $('forecast');
    wrap.innerHTML = '';
    days.forEach(d => {
      const el = document.createElement('div');
      el.className = 'day';
      el.innerHTML = `
        <div>${d.day}</div>
        <img src="${d.icon}" width="42">
        <div><b>${d.max}°</b> / ${d.min}°</div>
      `;
      wrap.appendChild(el);
    });
  }

  function renderHourly(hours) {
    const wrap = $('hourly');
    if (!wrap) return;
    wrap.innerHTML = '';
    hours.forEach(h => {
      const el = document.createElement('div');
      el.innerHTML = `
        <div>${h.time}</div>
        <img src="${h.icon}" width="36">
        <div>${h.temp}°</div>
      `;
      wrap.appendChild(el);
    });
  }

  function renderAQI() {
    const aqi = Math.floor(Math.random() * 150) + 10;
    if ($('aqiValue')) $('aqiValue').textContent = aqi;
    if ($('aqiStatus')) $('aqiStatus').textContent = aqi < 50 ? 'Good' : aqi < 100 ? 'Moderate' : 'Poor';
  }

  function renderSunPath(sunrise, sunset) {
    if (!sunrise || !sunset) return;
    const now = Date.now();
    const pct = Math.min(100, Math.max(0, (now - sunrise) / (sunset - sunrise) * 100));
    const bar = document.querySelector('.sun-progress');
    if (bar) bar.style.width = pct + '%';
  }

  /* =====================
     FETCH WEATHER
  ==================== */
  async function fetchByCity(city) {
    try {
      if (!city) throw Error('Enter city name');
      const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`).then(r => r.json());
      if (!g.results?.length) throw Error('City not found');
      const { latitude, longitude, name, country } = g.results[0];
      fetchByCoords(latitude, longitude, `${name}, ${country}`);
      saveRecent(`${name}, ${country}`);
    } catch (e) { showError(e.message); }
  }

  async function fetchByCoords(lat, lon, city) {
    try {
      const u = unit === 'C' ? 'celsius' : 'fahrenheit';
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,weathercode&daily=temperature_2m_max,temperature_2m_min,weathercode,sunrise,sunset&current_weather=true&temperature_unit=${u}&timezone=auto`;

      const j = await fetch(url).then(r => r.json());
      if (!j.current_weather) throw Error('Weather data unavailable');

      const cur = {
        temp: j.current_weather.temperature,
        feels: j.current_weather.temperature,
        desc: weatherName(j.current_weather.weathercode),
        icon: weatherIcon(j.current_weather.weathercode),
        humidity: 70,
        wind: j.current_weather.windspeed,
        pressure: 1012,
        visibility: 10,
        sunrise: j.daily?.sunrise ? new Date(j.daily.sunrise[0]) : null,
        sunset: j.daily?.sunset ? new Date(j.daily.sunset[0]) : null
      };

      renderCurrent(city, cur);
      renderAQI();
      renderSunPath(cur.sunrise, cur.sunset);

      if (j.daily?.time) {
        renderDaily(j.daily.time.map((t, i) => ({
          day: new Date(t).toLocaleDateString([], { weekday: 'short' }),
          max: j.daily.temperature_2m_max[i],
          min: j.daily.temperature_2m_min[i],
          icon: weatherIcon(j.daily.weathercode[i])
        })));
      }

      if (j.hourly?.time) {
        renderHourly(j.hourly.time.slice(0, 12).map((t, i) => ({
          time: new Date(t).getHours() + ':00',
          temp: j.hourly.temperature_2m[i],
          icon: weatherIcon(j.hourly.weathercode[i])
        })));
      }

      store.set('lastWeather', { lat, lon, city });

    } catch (e) { showError(e.message); }
  }

  /* =====================
     EVENTS
  ==================== */
  // Search button
  $('searchBtn').onclick = () => {
    const q = $('cityInput').value.trim();
    fetchByCity(q);
  };

  // Enter key works
  $('cityInput').onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('searchBtn').click();
    }
  };

  // Geolocation button
  $('locBtn').onclick = () => {
    navigator.geolocation.getCurrentPosition(
      p => fetchByCoords(p.coords.latitude, p.coords.longitude, 'Your Location'),
      () => showError('Location denied')
    );
  };

  // Unit toggle
  $('unitBtn')?.addEventListener('click', () => {
    unit = unit === 'C' ? 'F' : 'C';
    $('unitBtn').textContent = '°' + unit;
    store.set('unit', unit);
    const last = store.get('lastWeather');
    if (last) fetchByCoords(last.lat, last.lon, last.city);
  });

  // Theme toggle
  $('themeBtn')?.addEventListener('click', () => document.body.classList.toggle('light'));

  /* =====================
     OFFLINE + AUTO REFRESH
  ==================== */
  window.addEventListener('offline', () => $('offline')?.classList.remove('hidden'));
  window.addEventListener('online', () => $('offline')?.classList.add('hidden'));

  autoTimer = setInterval(() => {
    const last = store.get('lastWeather');
    if (last) fetchByCoords(last.lat, last.lon, last.city);
  }, 15 * 60 * 1000);

  /* =====================
     INIT
  ==================== */
  renderRecent();
  const last = store.get('lastWeather');
  if (last) {
    fetchByCoords(last.lat, last.lon, last.city);
  } else {
    fetchByCoords(defaultLat, defaultLon, defaultCity);
  }

});
