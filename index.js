// Yeh Express.js ka use karke ek chhota sa web server banata hai
const express = require('express');
const axios = require('axios'); 
const app = express();
const PORT = process.env.PORT || 3000;

// OneSignal ki Secret Keys (Aapko OneSignal Dashboard se milengi)
const ONESIGNAL_APP_ID = "YOUR_ONESIGNAL_APP_ID";
const ONESIGNAL_REST_API_KEY = "YOUR_ONESIGNAL_REST_API_KEY";

// Bhilai Coordinates (India ki standard timing ke liye)
const LAT = 21.2060;
const LNG = 81.2820;

// Grahon ki list aur Sequence (Same as Frontend)
const planets = [
    { id: 0, name: "Surya", english: "Sun", icon: "☀️" },
    { id: 1, name: "Chandra", english: "Moon", icon: "🌙" },
    { id: 2, name: "Mangal", english: "Mars", icon: "🔴" },
    { id: 3, name: "Budh", english: "Mercury", icon: "🟢" },
    { id: 4, name: "Guru", english: "Jupiter", icon: "🟡" },
    { id: 5, name: "Shukra", english: "Venus", icon: "✨" },
    { id: 6, name: "Shani", english: "Saturn", icon: "🪐" }
];
const horaSequence = [6, 4, 2, 0, 5, 3, 1]; 
const dayLords = [0, 1, 2, 3, 4, 5, 6];

// Yeh function check karega ki kya koi Hora shuru hone wali hai
async function checkAndNotifyHora() {
    try {
        const now = new Date();
        
        // 1. Aaj ka Sunrise Time API se nikalna
        const response = await axios.get(`https://api.sunrise-sunset.org/json?lat=${LAT}&lng=${LNG}&formatted=0`);
        let sunrise = new Date(response.data.results.sunrise);
        let sunset = new Date(response.data.results.sunset);
        
        if (now < sunrise) {
            sunrise.setDate(sunrise.getDate() - 1);
            sunset.setDate(sunset.getDate() - 1);
        }
        
        let nextSunrise = new Date(sunrise);
        nextSunrise.setDate(nextSunrise.getDate() + 1);

        let dayDurationMs = sunset.getTime() - sunrise.getTime();
        let nightDurationMs = nextSunrise.getTime() - sunset.getTime();
        let dayHoraDurationMs = dayDurationMs / 12;
        let nightHoraDurationMs = nightDurationMs / 12;

        let dayOfWeek = sunrise.getDay(); 
        let seqIndex = horaSequence.indexOf(dayLords[dayOfWeek]);
        let currentTimeMarker = sunrise.getTime();

        let generatedHoras = [];

        // 2. Aaj ki saari 24 Horas calculate karna
        for (let i = 0; i < 24; i++) {
            let currentPlanetId = horaSequence[(seqIndex + i) % 7];
            let isDayTime = i < 12;
            let duration = isDayTime ? dayHoraDurationMs : nightHoraDurationMs;
            
            generatedHoras.push({
                planet: planets.find(p => p.id === currentPlanetId),
                start: new Date(currentTimeMarker),
                end: new Date(currentTimeMarker + duration)
            });
            currentTimeMarker += duration;
        }

        // 3. Check karna: Kya koi Hora theek 5 minute baad shuru hone wali hai?
        let upcomingHora = null;
        for (let hora of generatedHoras) {
            let diffMs = hora.start.getTime() - now.getTime();
            let diffMins = Math.floor(diffMs / 60000);
            
            // Agar Hora start hone mein 0 se 5 minute bache hain
            if (diffMins >= 0 && diffMins <= 5) {
                upcomingHora = hora;
                break;
            }
        }

        // 4. Agar Hora aane wali hai, toh OneSignal ko Command bhejo!
        if (upcomingHora) {
            console.log(`Bingo! ${upcomingHora.planet.name} Hora is starting in 5 mins. Sending push notification...`);
            await sendPushNotification(upcomingHora.planet);
            return `Notification sent for ${upcomingHora.planet.name} Hora!`;
        } else {
            console.log("No upcoming Horas in the next 5 minutes.");
            return "Checked. No notification needed right now.";
        }

    } catch (error) {
        console.error("Error calculating Horas:", error.message);
        throw error;
    }
}

// 5. OneSignal ko API Request bhejne ka function
async function sendPushNotification(planet) {
    const headers = {
        "Content-Type": "application/json",
        "Authorization": `Basic ${ONESIGNAL_REST_API_KEY}`
    };

    const payload = {
        app_id: ONESIGNAL_APP_ID,
        // YAHAN MAGIC HAI: Sirf un phones ko bhejo jinka yeh planet tag 'true' hai
        filters: [
            {"field": "tag", "key": `notify_${planet.id}`, "relation": "=", "value": "true"}
        ],
        headings: {"en": `${planet.icon} ${planet.name} Hora Starting!`},
        contents: {"en": `Good time for ${planet.english} related activities. Tap to view Do's and Don'ts.`},
        url: "https://your-github-app-link.com" // Message click karne par app khul jayegi
    };

    try {
        await axios.post("https://onesignal.com/api/v1/notifications", payload, { headers: headers });
        console.log(`Successfully told OneSignal to alert users about ${planet.name}.`);
    } catch (err) {
        console.error("OneSignal Error:", err.response ? err.response.data : err.message);
    }
}

// 6. Yeh URL 'cron-job.org' hit karega har 5 minute mein
app.get('/cron-trigger', async (req, res) => {
    try {
        let status = await checkAndNotifyHora();
        res.status(200).send({ success: true, message: status });
    } catch (err) {
        res.status(500).send({ success: false, error: err.message });
    }
});

// Server start karna
app.listen(PORT, () => {
    console.log(`Backend Brain is awake and listening on port ${PORT}`);
});
