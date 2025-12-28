# Troubleshooting Guide - WebGazer Initialization

## Issue: "Failed to initialize eye tracking" Error

If you're seeing this error after granting camera permissions, follow these steps:

### Step 1: Check Browser Console
1. Open browser developer tools (Press F12)
2. Go to the "Console" tab
3. Look for error messages starting with "Step 1:", "Step 2:", etc.
4. Note the exact error message

### Step 2: Common Issues and Solutions

#### Issue A: "WebGazer library not loaded"
**Symptoms**: Error in console about WebGazer being undefined

**Solutions**:
- Check your internet connection
- The WebGazer CDN might be blocked - try a different network
- Check browser console for network errors loading `webgazer.js`
- Try refreshing the page

#### Issue B: "Camera permission denied"
**Symptoms**: Error about camera access

**Solutions**:
1. Check browser address bar for camera icon
2. Click the camera icon and select "Allow"
3. Go to browser settings → Privacy → Camera → Allow for this site
4. Refresh the page and try again

#### Issue C: "Camera is being used by another application"
**Symptoms**: Error about camera not readable

**Solutions**:
1. Close other apps using the camera (Zoom, Teams, Skype, etc.)
2. Close other browser tabs that might be using the camera
3. Restart your browser
4. Try again

#### Issue D: "WebGazer.begin() failed"
**Symptoms**: Error during Step 4 initialization

**Solutions**:
1. Ensure you're using a modern browser (Chrome, Firefox, Edge)
2. Try a different browser
3. Check if WebGazer video element appears (even if hidden)
4. Check browser console for specific error details
5. Try refreshing the page

### Step 3: Manual Testing

1. **Test Camera Access**:
   - Open browser console (F12)
   - Run: `navigator.mediaDevices.getUserMedia({ video: true }).then(stream => { console.log('Camera works!'); stream.getTracks().forEach(t => t.stop()); })`
   - If this fails, camera permissions are the issue

2. **Test WebGazer Loading**:
   - Open browser console (F12)
   - Run: `typeof webgazer`
   - Should return "object", not "undefined"
   - If undefined, WebGazer didn't load

3. **Check for Video Element**:
   - After initialization, check console for "Video element found"
   - If not found, WebGazer might be using mouse tracking

### Step 4: Browser-Specific Issues

#### Chrome/Edge
- Ensure site is on HTTPS or localhost
- Check chrome://settings/content/camera
- Try incognito mode (to rule out extensions)

#### Firefox
- Check about:preferences#privacy → Permissions → Camera
- Try private browsing mode

#### Safari
- Safari has limited WebGazer support
- Consider using Chrome or Firefox

### Step 5: Alternative Solutions

If WebGazer continues to fail:

1. **Continue Without Tracking**: Click "Continue Without Tracking" in the consent modal
2. **Check Network**: WebGazer loads from CDN - firewall/proxy might block it
3. **Try Different Browser**: Some browsers have better WebGazer support
4. **Check WebGazer Status**: Visit https://webgazer.cs.brown.edu/ to test if WebGazer works on your system

### Debug Information to Collect

If the issue persists, collect this information:

1. Browser name and version
2. Operating system
3. Console error messages (all of them)
4. Network tab showing if webgazer.js loaded successfully
5. Camera permissions status in browser settings

### Quick Fix Checklist

- [ ] Refreshed the page
- [ ] Granted camera permissions
- [ ] Closed other apps using camera
- [ ] Checked browser console for errors
- [ ] Tried different browser
- [ ] Verified internet connection
- [ ] Checked if WebGazer CDN is accessible


