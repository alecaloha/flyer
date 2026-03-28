const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();

// 允许跨域
app.use(cors());

app.get('/api/flipp', async (req, res) => {
  try {
    const { q, postal_code, locale = 'en-ca' } = req.query;

    if (!q || !postal_code) {
      return res.status(400).json({ error: '缺少必要参数 q 或 postal_code' });
    }

    // 第一步：搜索列表
    const searchResp = await axios.get('https://backflipp.wishabi.com/flipp/items/search', {
      params: { q, postal_code, locale, limit: 30 }, // 限制为30个防止超时
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json',
        'Referer': 'https://flipp.com/',
      },
      timeout: 8000,
    });

    let items = searchResp.data.items || searchResp.data.ecom_items || [];

    // 第二步：为前 20 个商品请求详情 (Vercel 免费版有 10s 限制，不宜过多)
    const enrichedItems = await Promise.all(
      items.slice(0, 50).map(async (item) => {
        const itemId = item.id || item.flyer_item_id;
        if (!itemId) return item;

        try {
          const detailResp = await axios.get(`https://backflipp.wishabi.com/flipp/items/${itemId}`, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            timeout: 2000,
          });
          const detail = detailResp.data;
          return {
            ...item,
            ...detail,
            clean_image_url: detail.clean_image_url || item.clean_image_url,
          };
        } catch (err) {
          return item;
        }
      })
    );

    res.json({
      ...searchResp.data,
      items: enrichedItems,
      total: items.length
    });

  } catch (error) {
    res.status(500).json({ error: '服务器错误', message: error.message });
  }
});

// 核心：导出 app，不要写 app.listen
module.exports = app;