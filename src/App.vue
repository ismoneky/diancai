<script>
export default {
  onLaunch() {
    // #ifdef MP-WEIXIN
    if (import.meta.env.VITE_CLOUD_ENV) wx.cloud.init({ env: import.meta.env.VITE_CLOUD_ENV })
    // #endif
  }
}
</script>
<style>
@import './style.css';
</style>
