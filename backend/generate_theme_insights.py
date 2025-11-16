#!/usr/bin/env python3
"""
Script to generate AI insights for all base_themes and sub_themes
and save them to a static JSON file.

Usage:
    cd backend
    python generate_theme_insights.py
"""
import os
import sys
import json
from collections import defaultdict
from dotenv import load_dotenv

# Load environment variables from .env file
script_dir = os.path.dirname(os.path.abspath(__file__))
env_path = os.path.join(script_dir, '..', '.env')
if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    # Try loading from backend/.env
    env_path = os.path.join(script_dir, '.env')
    if os.path.exists(env_path):
        load_dotenv(env_path)
    else:
        # Try loading from current directory
        load_dotenv()

# Add current directory to path to import modules
sys.path.insert(0, script_dir)

from supabase import create_client
from routes.ai_analysis import get_openai_client
from config import Config

def get_supabase_client():
    """Create Supabase client without Flask context"""
    return create_client(Config.SUPABASE_URL, Config.SUPABASE_KEY)

def get_all_themes():
    """Get all unique base_themes and sub_themes from database"""
    supabase = get_supabase_client()
    
    # Get all themes
    response = supabase.table('cb').select('base_theme,sub_theme').limit(100000).execute()
    data = response.data
    
    exclude_values = ['others', 'stock_market']
    
    # Get unique base_themes
    base_themes = sorted(set(
        d.get('base_theme') for d in data 
        if d.get('base_theme') and d.get('base_theme') not in exclude_values
    ))
    
    # Get unique sub_themes
    sub_themes = sorted(set(
        d.get('sub_theme') for d in data 
        if d.get('sub_theme') and d.get('sub_theme') not in exclude_values
    ))
    
    return base_themes, sub_themes

def get_theme_content(theme_type, theme_name):
    """Get content for a specific theme"""
    supabase = get_supabase_client()
    
    query = supabase.table('cb').select('content,sentiment,likes')
    
    # Filter by theme type
    if theme_type == 'base_theme':
        query = query.eq('base_theme', theme_name)
    else:
        query = query.eq('sub_theme', theme_name)
    
    # Exclude others and stock_market
    query = query.neq('base_theme', 'others')
    query = query.neq('base_theme', 'stock_market')
    query = query.neq('sub_theme', 'others')
    
    query = query.limit(1000)
    response = query.execute()
    all_data = response.data
    
    # Separate positive and negative content
    positive_contents = []
    negative_contents = []
    
    for item in all_data:
        content = item.get('content', '')
        if not content:
            continue
            
        sentiment = item.get('sentiment')
        likes = item.get('likes', 0) or 0
        
        # Determine if positive or negative
        is_positive = False
        is_negative = False
        
        if sentiment == 'positive':
            is_positive = True
        elif sentiment == 'negative':
            is_negative = True
        else:
            # Fallback to likes-based proxy
            if likes > 5:
                is_positive = True
            elif likes < -5:
                is_negative = True
        
        if is_positive:
            positive_contents.append(content)
        elif is_negative:
            negative_contents.append(content)
    
    return positive_contents, negative_contents

def generate_insights_for_theme(theme_type, theme_name, positive_contents, negative_contents, client):
    """Generate AI insights for a theme"""
    insights = {
        'positive_summary': '',
        'negative_summary': '',
        'positive_recommendations': [],
        'negative_recommendations': []
    }
    
    # Generate positive insights
    if positive_contents:
        # Include more content for better analysis
        sample_positive = positive_contents[:80] + positive_contents[-20:] if len(positive_contents) > 100 else positive_contents
        positive_text = '\n'.join([f"- {content[:400]}" for content in sample_positive[:40]])  # Show more content
        
        positive_prompt = f"""Analyze the following positive comments about "{theme_name}" (theme type: {theme_type}).

Positive Comments ({len(positive_contents)} total, showing sample of {len(sample_positive)}):
{positive_text}

Requirements:
1. Summary: Directly state specific examples of advantages mentioned in the comments. Do NOT use phrases like "The comments reflect..." or "The comments highlight...". Instead, directly list concrete examples (e.g., "Employees appreciate flexible work schedules and mentorship programs"). Keep it concise, 2-3 sentences maximum.
2. Recommendations: Provide 1-2 short phrases (not full sentences) summarizing improvement directions to maintain/enhance these positive aspects.

Format your response as JSON:
{{
  "summary": "Direct examples of advantages from comments",
  "recommendations": ["short phrase 1", "short phrase 2"]
}}

Example format:
{{
  "summary": "Employees value flexible FIFO schedules allowing more leisure time. They appreciate competitive compensation packages and union protections.",
  "recommendations": ["Maintain flexible work arrangements", "Continue competitive benefits"]
}}"""
        
        try:
            ai_response = client.chat.completions.create(
                model=Config.OPENAI_MODEL,
                messages=[
                    {"role": "system", "content": "You are a data analyst. Always respond in valid JSON format. Be direct and concise. Avoid generic introductory phrases."},
                    {"role": "user", "content": positive_prompt}
                ],
                temperature=0.7,
                max_tokens=600
            )
            
            response_text = ai_response.choices[0].message.content
            import re
            json_match = re.search(r'\{[\s\S]*\}', response_text)
            if json_match:
                positive_data = json.loads(json_match.group())
                insights['positive_summary'] = positive_data.get('summary', '')
                insights['positive_recommendations'] = positive_data.get('recommendations', [])[:2]  # Max 2 recommendations
            else:
                insights['positive_summary'] = response_text[:200]
        except Exception as e:
            print(f"Error generating positive insights for {theme_type} {theme_name}: {e}")
            insights['positive_summary'] = 'Unable to generate insights at this time.'
    
    # Generate negative insights
    if negative_contents:
        # Include more content for better analysis
        sample_negative = negative_contents[:80] + negative_contents[-20:] if len(negative_contents) > 100 else negative_contents
        negative_text = '\n'.join([f"- {content[:400]}" for content in sample_negative[:40]])  # Show more content
        
        negative_prompt = f"""Analyze the following negative comments about "{theme_name}" (theme type: {theme_type}).

Negative Comments ({len(negative_contents)} total, showing sample of {len(sample_negative)}):
{negative_text}

Requirements:
1. Summary: Directly state specific examples of problems or concerns mentioned in the comments. Do NOT use phrases like "The comments reflect..." or "The main concerns revolve around...". Instead, directly list concrete examples (e.g., "Employees report prolonged hiring processes taking months. Job requirements for graduate roles are unrealistic."). Keep it concise, 2-3 sentences maximum.
2. Recommendations: Provide 1-2 short phrases (not full sentences) summarizing improvement directions to address these concerns.

Format your response as JSON:
{{
  "summary": "Direct examples of problems from comments",
  "recommendations": ["short phrase 1", "short phrase 2"]
}}

Example format:
{{
  "summary": "Hiring processes take 3-6 months with unclear timelines. Job descriptions require 5+ years experience for graduate positions.",
  "recommendations": ["Streamline hiring timeline", "Align job requirements with role level"]
}}"""
        
        try:
            ai_response = client.chat.completions.create(
                model=Config.OPENAI_MODEL,
                messages=[
                    {"role": "system", "content": "You are a data analyst. Always respond in valid JSON format. Be direct and concise. Avoid generic introductory phrases."},
                    {"role": "user", "content": negative_prompt}
                ],
                temperature=0.7,
                max_tokens=600
            )
            
            response_text = ai_response.choices[0].message.content
            import re
            json_match = re.search(r'\{[\s\S]*\}', response_text)
            if json_match:
                negative_data = json.loads(json_match.group())
                insights['negative_summary'] = negative_data.get('summary', '')
                insights['negative_recommendations'] = negative_data.get('recommendations', [])[:2]  # Max 2 recommendations
            else:
                insights['negative_summary'] = response_text[:200]
        except Exception as e:
            print(f"Error generating negative insights for {theme_type} {theme_name}: {e}")
            insights['negative_summary'] = 'Unable to generate insights at this time.'
    
    return insights

def main():
    """Main function to generate all insights"""
    # Check OpenAI API key
    if not Config.OPENAI_API_KEY:
        print("Error: OPENAI_API_KEY not configured!")
        sys.exit(1)
    
    print("Fetching all themes from database...")
    base_themes, sub_themes = get_all_themes()
    print(f"Found {len(base_themes)} base_themes and {len(sub_themes)} sub_themes")
    
    client = get_openai_client()
    all_insights = {}
    
    # Process base_themes
    print("\nProcessing base_themes...")
    for i, theme in enumerate(base_themes, 1):
        print(f"[{i}/{len(base_themes)}] Processing base_theme: {theme}")
        try:
            positive_contents, negative_contents = get_theme_content('base_theme', theme)
            
            if not positive_contents and not negative_contents:
                print(f"  No content found for {theme}, skipping...")
                continue
            
            insights = generate_insights_for_theme('base_theme', theme, positive_contents, negative_contents, client)
            all_insights[f"base_theme_{theme}"] = insights
            print(f"  ✓ Generated insights for {theme}")
        except Exception as e:
            print(f"  ✗ Error processing {theme}: {e}")
            import traceback
            traceback.print_exc()
    
    # Process sub_themes
    print("\nProcessing sub_themes...")
    for i, theme in enumerate(sub_themes, 1):
        print(f"[{i}/{len(sub_themes)}] Processing sub_theme: {theme}")
        try:
            positive_contents, negative_contents = get_theme_content('sub_theme', theme)
            
            if not positive_contents and not negative_contents:
                print(f"  No content found for {theme}, skipping...")
                continue
            
            insights = generate_insights_for_theme('sub_theme', theme, positive_contents, negative_contents, client)
            all_insights[f"sub_theme_{theme}"] = insights
            print(f"  ✓ Generated insights for {theme}")
        except Exception as e:
            print(f"  ✗ Error processing {theme}: {e}")
            import traceback
            traceback.print_exc()
    
    # Save to JSON file
    data_dir = os.path.join(script_dir, 'data')
    os.makedirs(data_dir, exist_ok=True)
    output_file = os.path.join(data_dir, 'theme_insights.json')
    
    print(f"\nSaving insights to {output_file}...")
    with open(output_file, 'w', encoding='utf-8') as f:
        json.dump(all_insights, f, indent=2, ensure_ascii=False)
    
    print(f"✓ Successfully generated insights for {len(all_insights)} themes")
    print(f"✓ Saved to {output_file}")

if __name__ == '__main__':
    main()

