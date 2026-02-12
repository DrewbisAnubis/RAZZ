class LanguageManager:
    def __init__(self):
        self.languages = []
    def register_language(self, language):
        self.languages.append(language)
    def get_language_for_file(self, file_path):
        matches = []

        for language in self.languages:
            for ext in language.file_extensions:
                if file_path.endswith(ext):
                    matches.append(language)
        if len(matches) == 0:
            raise RuntimeError(f"No language registered for {file_path}")
        if len(matches) > 1:
            raise RuntimeError(f"Multiple languages match {file_path}")
        return matches[0]



