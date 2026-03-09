import fs from 'fs-extra';
import path from 'path';
import fm from 'front-matter';
import MarkdownIt from 'markdown-it';
import Handlebars from 'handlebars';
import { Feed } from 'feed';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const md = new MarkdownIt({ html: true });
const DIST = path.join(__dirname, '../public');
const CONTENT_POSTS = path.join(__dirname, '../content/posts');
const CONTENT_PAGES = path.join(__dirname, '../content/pages');
const TEMPLATES = path.join(__dirname, '../templates');
const DATA = path.join(__dirname, '../data');

async function build() {
    console.log('Starting build...');
    
    // Load Data
    const postsData = await fs.readJson(path.join(DATA, 'posts.json'));
    const categoriesData = await fs.readJson(path.join(DATA, 'categories.json'));
    const authorsData = await fs.readJson(path.join(DATA, 'authors.json'));

    // Load Templates
    const baseTplSource = await fs.readFile(path.join(TEMPLATES, 'base.html'), 'utf-8');
    const articleTplSource = await fs.readFile(path.join(TEMPLATES, 'article.html'), 'utf-8');
    const baseTpl = Handlebars.compile(baseTplSource);
    const articleTpl = Handlebars.compile(articleTplSource);

    // 1. Build Articles
    const posts = [];
    const postFiles = await fs.readdir(CONTENT_POSTS);
    for (const file of postFiles) {
        if (!file.endsWith('.md')) continue;
        const content = await fs.readFile(path.join(CONTENT_POSTS, file), 'utf-8');
        const { attributes, body } = fm(content);
        const htmlBody = md.render(body);
        const author = authorsData.find(a => a.id === attributes.author);
        
        const articleHtml = articleTpl({
            ...attributes,
            body: htmlBody,
            author: author.name,
            author_avatar: author.avatar,
            category_slug: attributes.category.toLowerCase().replace(/ /g, '-'),
            reading_time: Math.ceil(body.split(' ').length / 200),
            related_posts: postsData.filter(p => p.slug !== attributes.slug).slice(0, 3)
        });

        const schema = {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            "headline": attributes.title,
            "image": attributes.image,
            "datePublished": attributes.date,
            "author": {
                "@type": "Person",
                "name": author.name
            },
            "publisher": {
                "@type": "Organization",
                "name": "GratkAPL.com"
            },
            "description": attributes.meta_description
        };

        const finalHtml = baseTpl({
            title: attributes.title,
            description: attributes.meta_description,
            path: `articles/${attributes.slug}`,
            type: 'article',
            image: attributes.image,
            schema: JSON.stringify(schema),
            content: articleHtml
        });

        await fs.outputFile(path.join(DIST, 'articles', `${attributes.slug}.html`), finalHtml);
        posts.push({ ...attributes, author });
    }

    // 2. Build Pages (About, Contact, etc.)
    const pageFiles = await fs.readdir(CONTENT_PAGES);
    for (const file of pageFiles) {
        if (!file.endsWith('.md')) continue;
        const content = await fs.readFile(path.join(CONTENT_PAGES, file), 'utf-8');
        const { attributes, body } = fm(content);
        const htmlBody = md.render(body);
        
        const pageHtml = `<div class="max-w-4xl mx-auto px-4 py-12 prose prose-lg">${htmlBody}</div>`;
        
        const finalHtml = baseTpl({
            title: attributes.title,
            description: attributes.description,
            path: attributes.slug,
            type: 'website',
            content: pageHtml
        });

        await fs.outputFile(path.join(DIST, `${attributes.slug}.html`), finalHtml);
    }

    // 3. Build Category Pages
    for (const cat of categoriesData) {
        const catPosts = posts.filter(p => p.category.toLowerCase().replace(/ /g, '-') === cat.slug);
        const catPostsHtml = catPosts.map(post => `
            <article class="group border-b pb-8 mb-8 last:border-0">
                <div class="flex flex-col md:flex-row gap-6">
                    <a href="/articles/${post.slug}" class="md:w-1/3 overflow-hidden rounded-xl">
                        <img src="${post.image}" alt="${post.title}" class="w-full aspect-video object-cover group-hover:scale-105 transition duration-500" referrerPolicy="no-referrer">
                    </a>
                    <div class="md:w-2/3">
                        <div class="text-xs font-bold text-blue-600 uppercase mb-2">${post.category}</div>
                        <h3 class="text-2xl font-bold mb-3 group-hover:text-blue-600 transition">
                            <a href="/articles/${post.slug}">${post.title}</a>
                        </h3>
                        <p class="text-gray-600 text-sm line-clamp-2 mb-4">${post.meta_description}</p>
                        <div class="text-xs text-gray-500">${post.date}</div>
                    </div>
                </div>
            </article>
        `).join('');

        const catPageHtml = `
            <div class="max-w-4xl mx-auto px-4 py-12">
                <header class="mb-12 border-b pb-8">
                    <h1 class="text-4xl font-bold mb-2">Kategori: ${cat.name}</h1>
                    <p class="text-gray-500">Menampilkan semua tulisan dalam kategori ${cat.name}</p>
                </header>
                <div>${catPostsHtml || '<p class="text-gray-500 italic">Belum ada tulisan di kategori ini.</p>'}</div>
            </div>
        `;

        const finalCatHtml = baseTpl({
            title: `Kategori ${cat.name} - GratkAPL.com`,
            description: `Kumpulan artikel tentang ${cat.name} di GratkAPL.com.`,
            path: `categories/${cat.slug}`,
            type: 'website',
            content: catPageHtml
        });

        await fs.outputFile(path.join(DIST, 'categories', `${cat.slug}.html`), finalCatHtml);
    }

    // 4. Build Homepage with Pagination
    const POSTS_PER_PAGE = 5;
    const totalPages = Math.ceil(posts.length / POSTS_PER_PAGE);
    const sortedPosts = posts.sort((a, b) => new Date(b.date) - new Date(a.date));

    for (let i = 0; i < totalPages; i++) {
        const pageNum = i + 1;
        const start = i * POSTS_PER_PAGE;
        const end = start + POSTS_PER_PAGE;
        const pagePosts = sortedPosts.slice(start, end);

        const pagePostsHtml = pagePosts.map(post => `
            <article class="group">
                <a href="/articles/${post.slug}" class="block overflow-hidden rounded-2xl mb-6">
                    <img src="${post.image}" alt="${post.title}" class="w-full aspect-[21/9] object-cover group-hover:scale-105 transition duration-500" referrerPolicy="no-referrer">
                </a>
                <div class="flex items-center space-x-3 text-xs font-bold text-blue-600 uppercase tracking-widest mb-3">
                    <span>${post.category}</span>
                    <span class="text-gray-300">&middot;</span>
                    <span class="text-gray-500">${post.date}</span>
                </div>
                <h3 class="text-2xl md:text-3xl font-bold mb-4 group-hover:text-blue-600 transition">
                    <a href="/articles/${post.slug}">${post.title}</a>
                </h3>
                <p class="text-gray-600 leading-relaxed mb-6 line-clamp-3">
                    ${post.meta_description}
                </p>
                <a href="/articles/${post.slug}" class="inline-flex items-center font-bold text-sm text-gray-900 hover:text-blue-600 transition">
                    Baca Selengkapnya 
                    <svg class="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
                </a>
            </article>
        `).join('');

        const paginationHtml = `
            <div class="flex items-center justify-center space-x-4 mt-16 pt-8 border-t">
                ${pageNum > 1 ? `<a href="${pageNum === 2 ? '/' : `/page/${pageNum - 1}`}" class="px-4 py-2 border rounded-lg hover:bg-gray-50 transition">&larr; Sebelumnya</a>` : ''}
                <span class="text-gray-500 font-medium">Halaman ${pageNum} dari ${totalPages}</span>
                ${pageNum < totalPages ? `<a href="/page/${pageNum + 1}" class="px-4 py-2 border rounded-lg hover:bg-gray-50 transition">Selanjutnya &rarr;</a>` : ''}
            </div>
        `;

        const homeContentHtml = `
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-12">
                    <div class="lg:col-span-8">
                        <div class="mb-12 border-b pb-4">
                            <h2 class="text-2xl font-bold tracking-tight">Tulisan Terbaru</h2>
                        </div>
                        <div class="space-y-12">
                            ${pagePostsHtml}
                        </div>
                        ${totalPages > 1 ? paginationHtml : ''}
                    </div>
                    <aside class="lg:col-span-4 space-y-12">
                        <div class="bg-white border rounded-2xl p-8 text-center shadow-sm">
                            <img src="${authorsData[0].avatar}" alt="${authorsData[0].name}" class="w-24 h-24 rounded-full mx-auto mb-6 border-4 border-gray-50">
                            <h3 class="text-xl font-bold mb-2">${authorsData[0].name}</h3>
                            <p class="text-sm text-gray-500 mb-4 uppercase tracking-widest font-bold">${authorsData[0].role}</p>
                            <p class="text-gray-600 text-sm leading-relaxed mb-6">${authorsData[0].bio}</p>
                            <div class="flex justify-center space-x-4">
                                <a href="#" class="text-gray-400 hover:text-blue-600 transition"><svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z"/></svg></a>
                                <a href="#" class="text-gray-400 hover:text-blue-600 transition"><svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28-.073-1.689-.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg></a>
                            </div>
                        </div>
                        <div class="bg-white border rounded-2xl p-8 shadow-sm">
                            <h3 class="text-lg font-bold mb-6 border-b pb-4">Kategori</h3>
                            <ul class="space-y-4">
                                ${categoriesData.map(cat => `<li><a href="/categories/${cat.slug}" class="flex items-center justify-between text-gray-600 hover:text-blue-600 transition group"><span class="font-medium">${cat.name}</span><svg class="w-4 h-4 transform group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg></a></li>`).join('')}
                            </ul>
                        </div>
                    </aside>
                </div>
            </div>
        `;

        const finalPageHtml = baseTpl({
            title: pageNum === 1 ? "GratkAPL.com - Wawasan AI & Teknologi" : `Halaman ${pageNum} - GratkAPL.com`,
            description: "Dapatkan wawasan terbaru tentang AI, Teknologi, Pendidikan, dan Media Sosial langsung dari ahlinya.",
            path: pageNum === 1 ? "" : `page/${pageNum}`,
            type: 'website',
            content: homeContentHtml
        });

        if (pageNum === 1) {
            await fs.outputFile(path.join(__dirname, '../index.html'), finalPageHtml);
            await fs.outputFile(path.join(DIST, 'index.html'), finalPageHtml);
        } else {
            await fs.outputFile(path.join(DIST, 'page', `${pageNum}.html`), finalPageHtml);
        }
    }

    // 5. Generate RSS Feed
    const feed = new Feed({
        title: "GratkAPL.com",
        description: "Wawasan terbaru tentang AI, Teknologi, Pendidikan, dan Media Sosial.",
        id: "https://gratkapl.com/",
        link: "https://gratkapl.com/",
        language: "id",
        image: "https://gratkapl.com/icons/icon-512x512.png",
        favicon: "https://gratkapl.com/favicon.ico",
        copyright: `All rights reserved 2026, GratkAPL.com`,
        author: {
            name: authorsData[0].name,
            email: "hello@gratkapl.com",
            link: "https://gratkapl.com/about"
        }
    });

    posts.forEach(post => {
        feed.addItem({
            title: post.title,
            id: `https://gratkapl.com/articles/${post.slug}`,
            link: `https://gratkapl.com/articles/${post.slug}`,
            description: post.meta_description,
            content: post.meta_description,
            author: [{ name: post.author.name }],
            date: new Date(post.date),
            image: post.image
        });
    });

    await fs.outputFile(path.join(DIST, 'rss.xml'), feed.rss2());
    await fs.outputFile(path.join(DIST, 'atom.xml'), feed.atom1());

    // 6. Generate search.json
    const searchData = posts.map(p => ({
        title: p.title,
        url: `/articles/${p.slug}`,
        description: p.meta_description
    }));
    await fs.writeJson(path.join(DIST, 'search.json'), searchData);

    // 5. Generate Sitemap
    let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
    sitemap += `  <url><loc>https://techedu-blog.vercel.app/</loc><priority>1.0</priority></url>\n`;
    posts.forEach(p => {
        sitemap += `  <url><loc>https://techedu-blog.vercel.app/articles/${p.slug}</loc><lastmod>${p.date}</lastmod><priority>0.8</priority></url>\n`;
    });
    sitemap += `</urlset>`;
    await fs.outputFile(path.join(DIST, 'sitemap.xml'), sitemap);

    console.log('Build complete!');
}

build().catch(console.error);
