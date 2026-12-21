import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json());

// Initialize GoogleGenAI server client
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

/**
 * Text-to-Speech Endpoint using gemini-3.8-flash-tts
 */
app.post('/api/gemini/tts', async (req: Request, res: Response) => {
  try {
    const { text, voiceName = 'Fenrir' } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text prompt is required.' });
    }

    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        fallback: true,
      });
    }

    // Call gemini-3.8-flash-tts for robotic telemetry speech
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text,
              speechMetadata: {
                style: 'Crisp, confident high-tech robotics telemetry officer',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      return res.status(500).json({ error: 'No audio returned by model.', fallback: true });
    }

    return res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (error: any) {
    console.error('Error generating TTS:', error);
    return res.status(500).json({
      error: error.message || 'TTS generation failed',
      fallback: true,
    });
  }
});

/**
 * AI Robotics Advisor & Telemetry Diagnostics with Search Grounding
 */
app.post('/api/gemini/advisor', async (req: Request, res: Response) => {
  try {
    const { prompt, useSearch = true, robotTelemetry } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        text: 'Cố vấn JetBot AI: Hệ thống sẵn sàng! Bạn có thể kiểm tra động học vi sai, quét 360° RPLiDAR, hay điều khiển tự hành.',
      });
    }

    const telemetryContext = robotTelemetry
      ? `\n[THÔNG TIN TRẠNG THÁI HIỆN TẠI CỦA JETBOT]:
- Vận tốc dài: ${robotTelemetry.linearVelocity?.toFixed(2)} m/s
- Vận tốc góc: ${robotTelemetry.angularVelocity?.toFixed(2)} rad/s
- Khoảng cách vật cản gần nhất: ${robotTelemetry.minDistance !== undefined ? robotTelemetry.minDistance.toFixed(2) + 'm' : 'N/A'}
- Trạng thái điều hướng: ${robotTelemetry.navStatus || 'MANUAL'}
- Tọa độ: X=${robotTelemetry.x?.toFixed(2)}, Z=${robotTelemetry.z?.toFixed(2)}, Góc quay=${((robotTelemetry.heading * 180) / Math.PI).toFixed(1)}°
`
      : '';

    const systemInstruction = `Bạn là Trợ lý Kỹ thuật Robot JetBot AI (Waveshare JetBot & NVIDIA Jetson Nano với RPLiDAR A1 và Camera CSI).
Bạn am hiểu chuyên sâu về:
1. Cấu trúc phần cứng: Khung xe đĩa tròn nhôm anodize màu xanh lá, bánh xe mâm đúc hợp kim xanh dương lốp gai cao su, vi điều khiển Waveshare, NVIDIA Jetson Nano 4GB, cảm biến laser RPLiDAR 360 độ quét vật cản, camera CSI kết nối cáp dẹt AWM 20706.
2. Toán học và điều khiển: Động học vi sai (Differential Drive Kinematics), thuật toán SLAM (Cartographer, Gmapping), ROS/ROS2 nodes, bám làn đường (Lane Following qua ResNet/CNN).
3. Luôn phản hồi bằng tiếng Việt thân thiện, súc tích, chuyên nghiệp và chính xác kỹ thuật.`;

    const config: any = {
      systemInstruction,
    };

    if (useSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: `${telemetryContext}\nCâu hỏi/Yêu cầu: ${prompt}`,
      config,
    });

    const replyText = response.text || 'Không có phản hồi từ mô hình.';

    return res.json({
      text: replyText,
    });
  } catch (error: any) {
    console.error('Error querying robot advisor:', error);

    // Provide rich built-in robotics knowledge fallback if rate-limited
    const promptLower = (req.body.prompt || '').toLowerCase();
    let fallbackKnowledge = 'Hệ thống JetBot AI: Sẵn sàng hỗ trợ bạn về cấu hình phần cứng, động học vi sai, RPLiDAR 360° và ROS2.';

    if (promptLower.includes('động học') || promptLower.includes('kinematic') || promptLower.includes('vi sai')) {
      fallbackKnowledge = `[Kiến thức Động Học Vi Sai (Differential Drive Kinematics)]:
1. Khái niệm: JetBot sử dụng 2 bánh xe chủ động độc lập (bán kính R = 0.0325m) cách nhau một khoảng chiều rộng cơ sở L = 0.135m, cùng 1 bánh xe đa hướng (caster wheel) ở phía trước.
2. Phương trình vận tốc:
   • Vận tốc bánh trái: v_l = v - (ω * L) / 2
   • Vận tốc bánh phải: v_r = v + (ω * L) / 2
   • Tốc độ quay góc bánh: ω_l = v_l / R,  ω_r = v_r / R
3. Điều hướng:
   • Đi thẳng: v_l = v_r (ω = 0)
   • Xoay tại chỗ (Spin in place): v_l = -v_r (v = 0)
   • Bán kính quay vòng tức thời: ICR = v / ω.`;
    } else if (promptLower.includes('rplidar') || promptLower.includes('laser') || promptLower.includes('quét') || promptLower.includes('cảm biến')) {
      fallbackKnowledge = `[Thông số Cảm biến RPLiDAR A1 360° Laser Scanner]:
1. Nguyên lý: Đo khoảng cách bằng phương pháp Laser Triangulation (tam giác đạc quang học) quay 360 độ theo chiều kim đồng hồ.
2. Tần số quay: 5.5Hz - 10Hz (quay 330 - 600 vòng/phút qua động cơ DC và dây đai cao su).
3. Tốc độ lấy mẫu: Lên đến 8000 điểm mẫu/giây (8kHz).
4. Khoảng cách đo: Từ 0.15m đến 12m với sai số < 1%.
5. Ứng dụng: Lập bản đồ không gian 2D SLAM (Hector SLAM, Gmapping, Cartographer) và tránh vật cản tự động trong ROS2.`;
    } else if (promptLower.includes('ros') || promptLower.includes('navigation') || promptLower.includes('slam')) {
      fallbackKnowledge = `[Kiến trúc ROS 2 Navigation (Nav2) trên Waveshare JetBot]:
1. ROS Nodes chính:
   • \`/rplidar_node\`: Phát dữ liệu quét laser lên topic \`/scan\` (sensor_msgs/LaserScan).
   • \`/jetbot_motors\`: Nhận lệnh vận tốc \`/cmd_vel\` (geometry_msgs/Twist) điều khiển bánh xe qua chip PCA9685/I2C.
   • \`/camera/image_raw\`: Luồng hình ảnh CSI 1080p từ camera IMX219.
2. Localization & Mapping:
   • SLAM Toolbox tạo bản đồ Occupancy Grid Map \`/map\`.
   • AMCL (Adaptive Monte Carlo Localization) xác định vị trí robot.
3. Costmaps & Planner:
   • Global Costmap & Local Costmap tính toán vùng an toàn xung quanh vật cản từ LiDAR \`/scan\`.`;
    }

    return res.json({
      text: fallbackKnowledge,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JetBot 3D Simulation server running at http://localhost:${PORT}`);
  });
}

startServer();
