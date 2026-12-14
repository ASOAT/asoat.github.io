export const site = {
  title: "ASOAT's Blog",
  description: '记录数学、算法与计算机科学中的问题与思考。',
  author: 'ASOAT',
};

export const url = (path = '') => import.meta.env.BASE_URL.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
