function setupSecurityPanel(app) {
    document.getElementById('disableTracking').onclick = () => app.stopTracking();
    document.getElementById('recalibrate').onclick = () => {
        if(app.consentGiven) app.handleConsent(true);
        else app.showConsentModal();
    };

    const voice = document.getElementById('enableVoiceHelp');
    voice.disabled = !window.speechSynthesis;
    voice.onchange = () => {
        FOCAL_CONFIG.privacy.voiceAllowed = voice.checked;
        if(!voice.checked) window.speechSynthesis.cancel();
    };
}
