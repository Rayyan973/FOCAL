class AdaptiveUI {
    constructor() {
        this.activeInterventions = new Map();
        this.interventionCount = 0;
        this.handleConfusion = this.handleConfusion.bind(this);
        this.handleConfusionResolved = this.handleConfusionResolved.bind(this);
    }

    handleConfusion({zone, state}) {
        if(!zoneManager.getZone(zone)) return;
        const states = FOCAL_CONFIG.states;

        if(state === states.MILD) this.handleMildConfusion(zone);
        else if(state === states.MODERATE) this.handleModerateConfusion(zone);
        else if(state === states.SUSTAINED) this.handleSustainedConfusion(zone);
        else return;

        this.activeInterventions.set(zone, {type: state.toLowerCase(), startTime: Date.now()});
        this.interventionCount++;
    }

    handleMildConfusion(zone) {
        this.hideTooltip();
        zoneManager.getZone(zone).element.classList.add('confusion-highlight');
        this.tooltipTimeout = setTimeout(() => this.showTooltip(zone), FOCAL_CONFIG.ui.tooltipDelay);
    }

    handleModerateConfusion(zone) {
        this.handleMildConfusion(zone);
        if(FOCAL_CONFIG.ui.autoExpand) this.expandSection(zone);
        if(FOCAL_CONFIG.summariser.enabled) this.showSummariser(zone);
    }

    handleSustainedConfusion(zone) {
        this.handleModerateConfusion(zone);
        this.hideTooltip();
        document.getElementById('chatReply').textContent = 'Need help? This demo cannot contact a live agent.';
        document.getElementById('helpChatbot').style.display = 'block';
        this.offerVoiceHelp();
    }

    showTooltip(zone) {
        const tooltip = document.getElementById('confusionTooltip');
        document.getElementById('tooltipText').textContent = this.getTooltipMessage(zone);
        tooltip.style.display = 'block';

        const rect = zoneManager.getZone(zone).element.getBoundingClientRect();
        const top = rect.bottom + 8;
        const y = top + tooltip.offsetHeight <= innerHeight ? top : rect.top-tooltip.offsetHeight-8;
        tooltip.style.top = Math.max(8, y) + 'px';
        tooltip.style.left = Math.max(8, Math.min(rect.left, innerWidth-tooltip.offsetWidth-8)) + 'px';
        this.hideTimer = setTimeout(() => this.hideTooltip(), 5000);
    }

    hideTooltip() {
        clearTimeout(this.tooltipTimeout);
        clearTimeout(this.hideTimer);
        document.getElementById('confusionTooltip').style.display = 'none';
    }

    toggleSection(zone, open) {
        const terms = zone === 'TERMS_TEXT';
        const header = document.getElementById(terms ? 'termsLink' : 'feeBreakdownHeader');
        const content = document.getElementById(terms ? 'termsText' : 'feeBreakdownContent');
        if(open === undefined) open = content.style.display === 'none';

        content.style.display = open ? 'block' : 'none';
        header.classList.toggle('expanded', open);
        header.setAttribute('aria-expanded', String(open));
        zoneManager.recalculateZones();
    }

    expandSection(zone) {
        if(['TOTAL_SUMMARY', 'FEE_BREAKDOWN', 'TERMS_TEXT'].includes(zone)) {
            this.toggleSection(zone, true);
        }
    }

    showSummariser(zone) {
        document.querySelector('.summary-panel-content').textContent = this.getSummary(zone);
        document.getElementById('summaryPanel').style.display = 'block';
    }

    hideSummariser() {
        document.getElementById('summaryPanel').style.display = 'none';
    }

    hideSupport() {
        this.hideSummariser();
        document.getElementById('helpChatbot').style.display = 'none';
        if(FOCAL_CONFIG.privacy.voiceAllowed) window.speechSynthesis?.cancel();
    }

    offerVoiceHelp() {
        if(!FOCAL_CONFIG.voice.enabled || !FOCAL_CONFIG.privacy.voiceAllowed) return;
        const voice = window.speechSynthesis?.getVoices().find(v => v.localService && v.lang.startsWith('en'));
        if(!voice) return;

        const utterance = new SpeechSynthesisUtterance('Need help? Select a topic in the help panel.');
        utterance.voice = voice;
        window.speechSynthesis.speak(utterance);
    }

    getTooltipMessage(zone) {
        return {
            TOTAL_SUMMARY: 'This total includes the processing fee and tax.',
            FEE_BREAKDOWN: 'Open the breakdown to check each charge.',
            TERMS_TEXT: 'Read the terms before agreeing to proceed.',
            PROMO_SECTION: 'Try SAVE20 for a one-time demo discount.',
            SECURITY_PANEL: 'You can turn off the camera and continue checkout.',
            CONFIRM_BUTTON: 'This demo does not charge you.'
        }[zone] || 'Need help with this section?';
    }

    getSummary(zone) {
        if(zone === 'TOTAL_SUMMARY' || zone === 'FEE_BREAKDOWN') {
            let text = '$29.99 subscription + $2.50 processing + $2.70 tax';
            if(!document.getElementById('discount').hidden) text += ' − $7.04 discount';
            return text + ' = ' + document.getElementById('totalAmount').textContent;
        }
        if(zone === 'TERMS_TEXT') return 'The sample subscription renews until cancelled. You can cancel in account settings.';
        return this.getTooltipMessage(zone);
    }

    handleConfusionResolved({zone}) {
        zoneManager.getZone(zone)?.element.classList.remove('confusion-highlight');
        this.hideTooltip();
        this.hideSummariser();
        this.activeInterventions.delete(zone);
    }

    reset() {
        document.querySelectorAll('.confusion-highlight').forEach(el => el.classList.remove('confusion-highlight'));
        this.hideTooltip();
        this.hideSupport();
        this.activeInterventions.clear();
        this.interventionCount = 0;
    }

    getInterventionCount() {
        return this.interventionCount;
    }
}

const adaptiveUI = new AdaptiveUI();
