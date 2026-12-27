// AMap-Web/amap-lbs-skill @ cc418173bed7eaad7f40b67a46a09fce69be84eb
// MIT, see LICENSE.amap. Upstream walkingRoute with request-scoped dependencies.
// Avoid global environment mutation and filesystem access in Workers.
export function skill(ensureWebServiceKey, axios, console) {
  async function walkingRoute(params) {
    const key = await ensureWebServiceKey();

    const url = "https://restapi.amap.com/v3/direction/walking";

    const requestParams = {
      key: key,
      origin: params.origin,
      destination: params.destination,
      appname: "amap-lbs-skill",
    };

    try {
      console.log("🚶 正在规划步行路线...");
      const response = await axios.get(url, { params: requestParams });

      if (response.data.status === "1") {
        console.log("✅ 步行路线规划成功\n");
        return response.data;
      } else {
        console.error("❌ 步行路线规划失败:", response.data.info);
        return null;
      }
    } catch (error) {
      console.error("❌ 请求失败:", error.message);
      return null;
    }
  }

  return { walkingRoute };
}
