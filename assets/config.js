/* 后台地址：本机预览用自带的，正式网站用云开发 */
window.API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "/api" : "https://class3-d5gmwodjf0a85aa59-1342874194.ap-shanghai.app.tcloudbase.com/api";
/* 自动更新的间隔（分钟）。免费额度不够用就改成 10 或 15 */
window.REFRESH_MIN = 5;
