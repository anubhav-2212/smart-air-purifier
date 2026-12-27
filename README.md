# Smart Air Purifier

## Deploy the demo on Render

1. Commit and push the project files, including `render.yaml`, to the Git repository you will connect to Render.
2. In Render, select **New → Blueprint**, connect the repository and select the branch with `render.yaml`. Supply `MONGO_URI` for a MongoDB database reachable from Render. If you use Atlas, allow the Render service's outbound addresses in the Atlas IP access list.
3. Once deployed, copy `DEMO_PASSWORD` from the service's **Environment** page. Open the Render service URL for the dashboard and the same URL with `/demo` on your phone for Demo Input. Sign in to both with username `demo` and the generated password.
4. On the phone, **Send AQI** updates the dashboard score and automatic fan target. **Send MQ-135 and Dust** updates both sensor cards and charts together. Tap **Return to Sensor Input** to restore the ESP32 feed. You can test app control with the ESP32 powered off.

The Blueprint uses a free web service, so its first visit after inactivity can take about a minute. Demo and fan settings are held in memory and reset whenever the service restarts. Saved sensor readings are stored in MongoDB.

The ESP32 currently targets the local backend. To use the physical device with Render, its firmware needs the Render HTTPS URL, certificate validation, and the demo site's authentication for telemetry and fan requests.
