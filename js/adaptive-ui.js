/**
 * Adaptive UI Response Layer
 * Responds to confusion detection with contextual help
 */

class AdaptiveUI {
    constructor() {
        this.activeInterventions = new Map();
        this.interventionCount = 0;
        this.tooltipTimeout = null;
    }

    /**
     * Handle confusion detection
     */
    handleConfusion(confusionData) {
        const { zone, state, reasons, metrics } = confusionData;
        
        console.log(`Confusion detected in ${zone}: ${state}`, reasons);

        switch (state) {
            case FOCAL_CONFIG.states.MILD:
                this.handleMildConfusion(zone, reasons);
                break;
            case FOCAL_CONFIG.states.MODERATE:
                this.handleModerateConfusion(zone, reasons);
                break;
            case FOCAL_CONFIG.states.SUSTAINED:
                this.handleSustainedConfusion(zone, reasons);
                break;
        }

        this.interventionCount++;
    }

    /**
     * Handle mild confusion - subtle visual cues
     */
    handleMildConfusion(zone, reasons) {
        const zoneElement = zoneManager.getZone(zone);
        if (!zoneElement) return;

        // Add subtle highlight
        zoneElement.element.classList.add('confusion-highlight');

        // Show tooltip after delay
        if (this.tooltipTimeout) {
            clearTimeout(this.tooltipTimeout);
        }

        this.tooltipTimeout = setTimeout(() => {
            this.showTooltip(zone, this.getTooltipMessage(zone));
        }, FOCAL_CONFIG.ui.tooltipDelay);

        // Store intervention
        this.activeInterventions.set(zone, {
            type: 'mild',
            startTime: Date.now()
        });
    }

    /**
     * Handle moderate confusion - expand sections, show clarifications
     */
    handleModerateConfusion(zone, reasons) {
        // First apply mild interventions
        this.handleMildConfusion(zone, reasons);

        // Auto-expand relevant sections
        if (FOCAL_CONFIG.ui.autoExpand) {
            this.expandSection(zone);
        }

        // Update intervention
        const intervention = this.activeInterventions.get(zone);
        if (intervention) {
            intervention.type = 'moderate';
        }
    }

    /**
     * Handle sustained confusion - offer human help
     */
    handleSustainedConfusion(zone, reasons) {
        // Apply moderate interventions
        this.handleModerateConfusion(zone, reasons);

        // Show help chatbot
        this.showHelpChatbot(zone);

        // Update intervention
        const intervention = this.activeInterventions.get(zone);
        if (intervention) {
            intervention.type = 'sustained';
        }
    }

    /**
     * Show contextual tooltip
     */
    showTooltip(zone, message) {
        const tooltip = document.getElementById('confusionTooltip');
        const tooltipText = document.getElementById('tooltipText');
        
        if (!tooltip || !tooltipText) return;

        tooltipText.textContent = message;
        tooltip.style.display = 'block';

        // Position tooltip near the zone
        const zoneElement = zoneManager.getZone(zone);
        if (zoneElement) {
            const rect = zoneElement.element.getBoundingClientRect();
            tooltip.style.top = `${rect.bottom + 10}px`;
            tooltip.style.left = `${rect.left}px`;
        }

        // Auto-dismiss after 5 seconds
        setTimeout(() => {
            this.hideTooltip();
        }, 5000);
    }

    /**
     * Hide tooltip
     */
    hideTooltip() {
        const tooltip = document.getElementById('confusionTooltip');
        if (tooltip) {
            tooltip.style.display = 'none';
        }
    }

    /**
     * Get contextual tooltip message for zone
     */
    getTooltipMessage(zone) {
        const messages = {
            'TOTAL_SUMMARY': 'This is your total amount including all fees and taxes. Click the fee breakdown below for details.',
            'FEE_BREAKDOWN': 'This shows how your total is calculated. The processing fee covers payment processing, and tax is based on your location.',
            'TERMS_TEXT': 'By checking this box, you agree to our terms of service. Your subscription will auto-renew unless cancelled.',
            'CONFIRM_BUTTON': 'Click here to complete your payment. Your payment is secure and encrypted.',
            'PROMO_SECTION': 'Enter a valid promo code here to apply a discount. This is optional.'
        };

        return messages[zone] || 'Need help understanding this section?';
    }

    /**
     * Expand a section based on zone
     */
    expandSection(zone) {
        if (zone === 'FEE_BREAKDOWN') {
            const header = document.getElementById('feeBreakdownHeader');
            const content = document.getElementById('feeBreakdownContent');
            
            if (header && content) {
                content.style.display = 'block';
                header.classList.add('expanded');
            }
        } else if (zone === 'TERMS_TEXT') {
            const termsText = document.getElementById('termsText');
            if (termsText) {
                termsText.style.display = 'block';
            }
        }
    }

    /**
     * Show help chatbot
     */
    showHelpChatbot(zone) {
        const chatbot = document.getElementById('helpChatbot');
        if (chatbot) {
            chatbot.style.display = 'block';
        }
    }

    /**
     * Hide help chatbot
     */
    hideHelpChatbot() {
        const chatbot = document.getElementById('helpChatbot');
        if (chatbot) {
            chatbot.style.display = 'none';
        }
    }

    /**
     * Handle confusion resolution
     */
    handleConfusionResolved(resolutionData) {
        const { previousState, zone } = resolutionData;
        
        console.log(`Confusion resolved in ${zone}`);

        // Remove visual highlights
        const zoneElement = zoneManager.getZone(zone);
        if (zoneElement) {
            zoneElement.element.classList.remove('confusion-highlight');
        }

        // Hide tooltip
        this.hideTooltip();

        // Remove intervention
        this.activeInterventions.delete(zone);

        // Don't auto-hide chatbot (user might still want help)
    }

    /**
     * Get intervention count
     */
    getInterventionCount() {
        return this.interventionCount;
    }

    /**
     * Reset all interventions
     */
    reset() {
        // Remove all highlights
        document.querySelectorAll('.confusion-highlight').forEach(el => {
            el.classList.remove('confusion-highlight');
        });

        // Hide tooltips and chatbot
        this.hideTooltip();
        this.hideHelpChatbot();

        // Clear timeouts
        if (this.tooltipTimeout) {
            clearTimeout(this.tooltipTimeout);
        }

        // Reset counters
        this.activeInterventions.clear();
        this.interventionCount = 0;
    }
}

// Initialize global adaptive UI
const adaptiveUI = new AdaptiveUI();

