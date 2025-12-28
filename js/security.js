// Open/Close Security Panel
const openPanelBtn = document.getElementById('openSecurityPanel');
const closePanelBtn = document.getElementById('closeSecurityPanel');
const securityPanel = document.getElementById('securityPanel');

if (openPanelBtn && closePanelBtn && securityPanel) {
    openPanelBtn.addEventListener('click', () => {
        securityPanel.style.display = 'block';
    });

    closePanelBtn.addEventListener('click', () => {
        securityPanel.style.display = 'none';
    });
}

// Handle toggles
const allowDataStorageCheckbox = document.getElementById('allowDataStorage');
const enableVoiceHelpCheckbox = document.getElementById('enableVoiceHelp');

allowDataStorageCheckbox?.addEventListener('change', (e) => {
    FOCAL_CONFIG.privacy.persistData = e.target.checked;
    console.log('[SecurityPanel] Local data storage:', e.target.checked);
});

enableVoiceHelpCheckbox?.addEventListener('change', (e) => {
    FOCAL_CONFIG.voice = FOCAL_CONFIG.voice || {};
    FOCAL_CONFIG.voice.enabled = e.target.checked;
    console.log('[SecurityPanel] Voice help enabled:', e.target.checked);
});
